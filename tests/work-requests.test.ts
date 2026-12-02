// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { approvedCatalog } from "./support/catalog.ts";
import { TestDatabase } from "./support/database.ts";
import { organization, type Organization } from "./support/fixtures.ts";
import { period } from "./support/work.ts";

let db: TestDatabase;
let org: Organization;
let products: number[];
let november: number;

const REASON = "Lãnh đạo Sở giao trực tiếp tại cuộc họp ngày 05/11, cần báo cáo trước khi kết thúc tháng";
const REQUEST = `INSERT INTO work_requests (period_id, official_id, title, output, coefficient, quantity, due_on, reason)
  VALUES ($1, $2, $3, 'Báo cáo', 2, 1, '2026-11-20', $4) RETURNING id, status, output`;

before(async () => {
  db = await TestDatabase.create();
  org = await organization(db);
  ({ products } = await approvedCatalog(db));
  november = await period(db, 11);
});

after(async () => {
  await db.drop();
});

test("a civil servant registers an extra task for themselves with a reason", async () => {
  const [row] = await db.as(org.staffA1.caller, REQUEST, [november, org.staffA1.id, "Tổng hợp ý kiến góp ý dự thảo", REASON]);
  assert.equal(row!.status, "pending");
  await assert.rejects(
    db.as(org.staffA1.caller, REQUEST, [november, org.staffA1.id, "Việc thêm", "Việc gấp"]),
    /phải ghi lý do dài ít nhất 50 ký tự/,
  );
  await assert.rejects(db.as(org.staffA1.caller, REQUEST, [november, org.staffA2.id, "Đăng ký hộ", REASON]), /row-level security/);
  await db.owner("UPDATE units SET managed_by = NULL WHERE id = $1", [org.agency]);
  try {
    await assert.rejects(db.as(org.director.caller, REQUEST, [november, org.director.id, "Việc của giám đốc", REASON]), /do cấp trên đánh giá/);
  } finally {
    await db.owner("UPDATE units SET managed_by = $1 WHERE id = $2", [org.managing, org.agency]);
  }
  const [product] = await db.as(
    org.staffA1.caller,
    `INSERT INTO work_requests (period_id, official_id, product_id, title, quantity, due_on, reason)
     VALUES ($1, $2, $3, 'Phát hành văn bản gấp', 3, '2026-11-20', $4) RETURNING output`,
    [november, org.staffA1.id, products[1], REASON],
  );
  assert.equal(product!.output, "Lượt");
});

test("only the workflow decides a request, and a sent request can be neither edited nor withdrawn", async () => {
  const [row] = await db.as(org.staffA2.caller, REQUEST, [november, org.staffA2.id, "Chuẩn bị tài liệu hội nghị", REASON]);
  await assert.rejects(
    db.as(org.staffA2.caller, "UPDATE work_requests SET status = 'accepted' WHERE id = $1", [row!.id]),
    /permission denied/,
  );
  await assert.rejects(
    db.owner("UPDATE work_requests SET opened_at = now() WHERE id = $1", [row!.id]),
    /chỉ được ghi qua quy trình giao việc/,
  );
  await assert.rejects(
    db.as(
      org.staffA2.caller,
      `INSERT INTO work_requests (period_id, official_id, title, output, coefficient, quantity, due_on, reason, status)
       VALUES ($1, $2, 'Tự duyệt', 'Báo cáo', 2, 1, '2026-11-20', $3, 'accepted')`,
      [november, org.staffA2.id, REASON],
    ),
    /quy trình giao việc/,
  );
  await db.flow("UPDATE work_requests SET opened_at = now(), reviewer_id = $2 WHERE id = $1", [row!.id, org.headA.id]);
  const withdrawn = await db.as(org.staffA2.caller, "DELETE FROM work_requests WHERE id = $1 RETURNING id", [row!.id]);
  assert.deepEqual(withdrawn, []);
  await assert.rejects(db.flow("UPDATE work_requests SET title = 'Đổi tên' WHERE id = $1", [row!.id]), /Không sửa được nội dung/);
  const [draft] = await db.as(org.staffA2.caller, REQUEST, [november, org.staffA2.id, "Đăng ký nhầm", REASON]);
  const removed = await db.as(org.staffA2.caller, "DELETE FROM work_requests WHERE id = $1 RETURNING id", [draft!.id]);
  assert.equal(removed.length, 1);
});

test("sample data keeps the day a request was written, a civil servant cannot", async () => {
  const insert = `INSERT INTO work_requests (period_id, official_id, title, output, coefficient, quantity, due_on, reason, created_at)
    VALUES ($1, $2, $3, 'Báo cáo', 2, 1, '2026-11-20', $4, '2026-11-03 09:00+07') RETURNING created_at`;
  const [kept] = await db.flow(insert, [november, org.staffA1.id, "Tổng hợp báo cáo nhanh của tháng", REASON]);
  assert.equal((kept!.created_at as Date).toISOString(), "2026-11-03T02:00:00.000Z");
  const [forced] = await db.as(org.staffA1.caller, insert, [november, org.staffA1.id, "Tổng hợp báo cáo nhanh của quý", REASON]);
  assert.ok(Date.now() - (forced!.created_at as Date).getTime() < 60_000);
});

test("each person sees the requests of the people they may see", async () => {
  const count = async (caller: { sub: string; roles: string[] }) => {
    const [row] = await db.as(caller, "SELECT count(*)::int AS n FROM work_requests");
    return row!.n;
  };
  const [total] = await db.owner("SELECT count(*)::int AS n FROM work_requests");
  assert.equal(await count(org.headA.caller), total!.n);
  assert.equal(await count(org.headB.caller), 0);
  const [own] = await db.owner("SELECT count(*)::int AS n FROM work_requests WHERE official_id = $1", [org.staffA1.id]);
  assert.equal(await count(org.staffA1.caller), own!.n);
});

test("the history of a task is written only by the workflow and never changes once committed", async () => {
  const [task] = await db.as(
    org.headA.caller,
    "INSERT INTO assignments (period_id, official_id, product_id, title, quantity, due_on) VALUES ($1, $2, $3, 'Soạn công văn', 1, '2026-11-20') RETURNING id",
    [november, org.staffA1.id, products[0]],
  );
  await assert.rejects(
    db.as(
      org.staffA1.caller,
      "INSERT INTO work_actions (assignment_id, official_id, kind, actor_id, completed_quantity) VALUES ($1, $2, 'report', $2, 1)",
      [task!.id, org.staffA1.id],
    ),
    /permission denied/,
  );
  const insert = `INSERT INTO work_actions (assignment_id, official_id, kind, actor_id, completed_quantity, committed_at)
    VALUES ($1, $2, 'report', $2, 1, now()) RETURNING id`;
  await assert.rejects(db.owner(insert, [task!.id, org.staffA1.id]), /chỉ được ghi chính thức qua quy trình/);
  const [action] = await db.flow(insert, [task!.id, org.staffA1.id]);
  await assert.rejects(db.flow("UPDATE work_actions SET note = 'Sửa lại' WHERE id = $1", [action!.id]), /đã ghi chính thức/);
  await assert.rejects(db.flow("DELETE FROM work_actions WHERE id = $1", [action!.id]), /đã ghi chính thức/);
  await assert.rejects(
    db.owner(
      "INSERT INTO work_actions (assignment_id, official_id, kind, actor_id, outcome) VALUES ($1, $2, 'handle', $3, 'transfer')",
      [task!.id, org.staffA1.id, org.headA.id],
    ),
    /check constraint/,
  );
  const [seen] = await db.as(org.staffA1.caller, "SELECT count(*)::int AS n FROM work_actions");
  const [hidden] = await db.as(org.headB.caller, "SELECT count(*)::int AS n FROM work_actions");
  assert.deepEqual([seen!.n, hidden!.n], [1, 0]);
});

test("the agency head registers an extra task that only the head of the managing body sees among the evaluators", async () => {
  const [row] = await db.as(org.director.caller, REQUEST, [november, org.director.id, "Chủ trì hội nghị tổng kết của ngành", REASON]);
  assert.equal(row!.status, "pending");
  const ids = async (caller: { sub: string; roles: string[] }) =>
    (await db.as(caller, "SELECT official_id FROM work_requests ORDER BY id")).map((item) => Number(item.official_id));
  assert.deepEqual(new Set(await ids(org.superior.caller)), new Set([org.director.id]));
  assert.ok(!(await ids(org.headA.caller)).includes(org.director.id));
});
