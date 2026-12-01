// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { approvedCatalog } from "./support/catalog.ts";
import { TestDatabase } from "./support/database.ts";
import { organization, type Organization, type Person } from "./support/fixtures.ts";
import { period } from "./support/work.ts";

let db: TestDatabase;
let org: Organization;
let products: number[];
let november: number;

const LOG = "INSERT INTO work_logs (assignment_id, hours, content) VALUES ($1, $2, $3) RETURNING *";
const NOT_FOUND = (error: { code?: string }) => error.code === "PT404";

before(async () => {
  db = await TestDatabase.create();
  org = await organization(db);
  ({ products } = await approvedCatalog(db));
  november = await period(db, 11);
});

after(async () => {
  await db.drop();
});

interface Spec {
  open?: boolean;
  head?: Person;
  periodId?: number;
  due?: string;
}

async function assign(person: Person, spec: Spec = {}): Promise<number> {
  const head = spec.head ?? org.headA;
  const [row] = await db.as(
    head.caller,
    "INSERT INTO assignments (period_id, official_id, product_id, title, quantity, due_on) VALUES ($1, $2, $3, 'Soạn công văn', 1, $4) RETURNING id",
    [spec.periodId ?? november, person.id, products[0], spec.due ?? "2026-11-20"],
  );
  if (spec.open ?? true) {
    await db.flow("UPDATE assignments SET opened_at = now(), stage = 'open', reviewer_id = $2 WHERE id = $1", [row!.id, head.id]);
  }
  return Number(row!.id);
}

async function today(): Promise<string> {
  const [row] = await db.superuser("SELECT current_date::text AS day");
  return String(row!.day);
}

test("a civil servant logs work on their own task in progress, dated by the server", async () => {
  const task = await assign(org.staffA1);
  const [row] = await db.as(
    org.staffA1.caller,
    `INSERT INTO work_logs (assignment_id, period_id, official_id, logged_on, created_at, hours, content)
     VALUES ($1, $2, $3, '2020-01-02', '2020-01-02 08:00+07', 2.5, '  Soạn dự thảo công văn gửi các sở  ') RETURNING *, logged_on::text AS day`,
    [task, november + 100, org.staffA2.id],
  );
  assert.equal(row!.day, await today());
  assert.equal(row!.official_id, org.staffA1.id);
  assert.equal(row!.period_id, november);
  assert.equal(row!.content, "Soạn dự thảo công văn gửi các sở");
  assert.ok(Date.now() - (row!.created_at as Date).getTime() < 60_000);
});

test("logs are refused on tasks of other people, on tasks not in progress and with wrong hours", async () => {
  const task = await assign(org.staffA1);
  for (const person of [org.staffA2, org.headA, org.hr]) {
    await assert.rejects(db.as(person.caller, LOG, [task, 1, "Ghi hộ"]), NOT_FOUND);
  }
  await assert.rejects(db.as(org.staffA1.caller, LOG, [task + 1000, 1, "Không có công việc"]), NOT_FOUND);
  const draft = await assign(org.staffA1, { open: false });
  await assert.rejects(db.as(org.staffA1.caller, LOG, [draft, 1, "Chưa được giao"]), /chưa được gửi cho công chức/);
  const sent = await assign(org.staffA1);
  await db.flow("UPDATE assignments SET stage = 'submitted', completed_quantity = 1, completed_on = current_date WHERE id = $1", [sent]);
  await assert.rejects(db.as(org.staffA1.caller, LOG, [sent, 1, "Sau khi nộp"]), /đang chờ duyệt/);
  await assert.rejects(db.as(org.staffA1.caller, LOG, [task, 1, "   "]), /Hãy ghi nội dung/);
  for (const hours of [0, -1, 24.5]) {
    await assert.rejects(db.as(org.staffA1.caller, LOG, [task, hours, "Số giờ sai"]), /lớn hơn 0 và không quá 24/);
  }
});

test("the hours of one person in one day add up to at most 24", async () => {
  const first = await assign(org.staffA2);
  const second = await assign(org.staffA2);
  await db.as(org.staffA2.caller, LOG, [first, 20, "Trực ban phòng chống lụt bão"]);
  await assert.rejects(db.as(org.staffA2.caller, LOG, [second, 4.5, "Tổng hợp báo cáo nhanh"]), /đã ghi 20 giờ, ghi thêm 4,5 giờ sẽ vượt 24 giờ/);
  await db.as(org.staffA2.caller, LOG, [second, 4, "Tổng hợp báo cáo nhanh"]);
  await db.flow("INSERT INTO work_logs (assignment_id, logged_on, hours, content) VALUES ($1, current_date - 1, 20, 'Hôm qua')", [first]);
});

test("each person sees the logs of the people they may see", async () => {
  const count = async (person: Person) => {
    const [row] = await db.as(person.caller, "SELECT count(*)::int AS n FROM work_logs");
    return row!.n;
  };
  const [total] = await db.owner("SELECT count(*)::int AS n FROM work_logs");
  const [own] = await db.owner("SELECT count(*)::int AS n FROM work_logs WHERE official_id = $1", [org.staffA1.id]);
  assert.ok(Number(own!.n) > 0 && Number(own!.n) < Number(total!.n));
  assert.equal(await count(org.staffA1), own!.n);
  assert.equal(await count(org.headA), total!.n);
  assert.equal(await count(org.hr), total!.n);
  assert.equal(await count(org.director), total!.n);
  assert.equal(await count(org.headB), 0);
});

test("only the author removes a log, on the day it was written, while the task is in progress", async () => {
  const task = await assign(org.staffB1, { head: org.headB });
  const [kept] = await db.as(org.staffB1.caller, LOG, [task, 1, "Họp với đơn vị phối hợp"]);
  const [removed] = await db.as(org.staffB1.caller, LOG, [task, 1, "Ghi nhầm công việc"]);
  const [old] = await db.flow(
    "INSERT INTO work_logs (assignment_id, logged_on, hours, content) VALUES ($1, current_date - 1, 3, 'Đọc hồ sơ') RETURNING id",
    [task],
  );
  assert.deepEqual(await db.as(org.headB.caller, "DELETE FROM work_logs WHERE id = $1 RETURNING id", [kept!.id]), []);
  assert.deepEqual(await db.as(org.staffB1.caller, "DELETE FROM work_logs WHERE id = $1 RETURNING id", [old!.id]), []);
  await assert.rejects(db.owner("DELETE FROM work_logs WHERE id = $1", [old!.id]), /hôm nay của công việc đang thực hiện/);
  const deleted = await db.as(org.staffB1.caller, "DELETE FROM work_logs WHERE id = $1 RETURNING id", [removed!.id]);
  assert.equal(deleted.length, 1);
  await assert.rejects(db.as(org.staffB1.caller, "UPDATE work_logs SET hours = 8 WHERE id = $1", [kept!.id]), /permission denied/);
  await assert.rejects(db.owner("UPDATE work_logs SET hours = 8 WHERE id = $1", [kept!.id]), /không sửa được/);
  await db.flow("UPDATE assignments SET stage = 'submitted', completed_quantity = 1, completed_on = current_date WHERE id = $1", [task]);
  await assert.rejects(
    db.as(org.staffB1.caller, "DELETE FROM work_logs WHERE id = $1", [kept!.id]),
    /hôm nay của công việc đang thực hiện/,
  );
});

test("a new or removed log is announced to the civil servant and the reviewer", async () => {
  const task = await assign(org.staffA1);
  const channels = async () => {
    const rows = await db.superuser("SELECT channel, data FROM core.outbox WHERE data = $1::jsonb ORDER BY id", [
      JSON.stringify({ assignment: task }),
    ]);
    return rows.map((row) => row.channel);
  };
  const [entry] = await db.as(org.staffA1.caller, LOG, [task, 1.5, "Rà soát số liệu"]);
  assert.deepEqual((await channels()).sort(), ["user:kpi.u-headA", "user:kpi.u-staffA1"]);
  await db.as(org.staffA1.caller, "DELETE FROM work_logs WHERE id = $1", [entry!.id]);
  assert.equal((await channels()).length, 4);
  await db.flow("INSERT INTO work_logs (assignment_id, logged_on, hours, content) VALUES ($1, current_date - 2, 2, 'Dữ liệu mẫu')", [task]);
  assert.equal((await channels()).length, 4);
});

test("sample data keeps the given day, and logs of a closed month cannot change", async () => {
  const october = await period(db, 10);
  const task = await assign(org.staffA1, { periodId: october, due: "2026-10-20" });
  const [row] = await db.flow(
    "INSERT INTO work_logs (assignment_id, logged_on, hours, content) VALUES ($1, '2026-10-12', 3, 'Soạn dự thảo') RETURNING id, logged_on::text AS day",
    [task],
  );
  assert.equal(row!.day, "2026-10-12");
  await db.ownerTransaction([
    [`SET LOCAL kpi.closing = '${october}'`, []],
    ["UPDATE periods SET status = 'closed', closed_at = now(), config_version_id = 1 WHERE id = $1", [october]],
  ]);
  await assert.rejects(db.as(org.staffA1.caller, LOG, [task, 1, "Sau khi chốt"]), /Kỳ đã chốt/);
  await assert.rejects(
    db.flow("INSERT INTO work_logs (assignment_id, logged_on, hours, content) VALUES ($1, '2026-10-13', 1, 'Sau khi chốt')", [task]),
    /Kỳ đã chốt/,
  );
  await assert.rejects(db.owner("DELETE FROM work_logs WHERE id = $1", [row!.id]), /Kỳ đã chốt/);
});
