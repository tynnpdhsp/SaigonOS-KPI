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

const LONG = "Đơn vị phối hợp gửi số liệu chậm ba ngày so với kế hoạch đã thống nhất trong tháng";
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

async function assign(person: Person, quantity = 2, open = true): Promise<number> {
  const [row] = await db.as(
    org.headA.caller,
    "INSERT INTO assignments (period_id, official_id, product_id, title, quantity, due_on) VALUES ($1, $2, $3, 'Soạn công văn', $4, '2026-11-20') RETURNING id",
    [november, person.id, products[0], quantity],
  );
  if (open) {
    await db.flow("UPDATE assignments SET opened_at = now(), stage = 'open', reviewer_id = $2 WHERE id = $1", [row!.id, org.headA.id]);
  }
  return Number(row!.id);
}

async function upload(owner: Person, status = "clean", name = "cong-van.pdf"): Promise<string> {
  const [row] = await db.superuser(
    "INSERT INTO core.files (owner, name, type, size, status) VALUES ($1, $2, 'application/pdf', 1000, $3) RETURNING id",
    [owner.caller.sub, name, status],
  );
  return String(row!.id);
}

async function submitted(person: Person, files: string[]): Promise<number> {
  const task = await assign(person);
  await db.as(person.caller, "SELECT report_assignment($1, 2, $2::uuid[])", [task, files]);
  await db.flow("UPDATE work_actions SET committed_at = now() WHERE assignment_id = $1", [task]);
  await db.flow("UPDATE assignments SET stage = 'submitted', completed_quantity = 2, completed_on = current_date WHERE id = $1", [task]);
  return task;
}

const REPORT = "SELECT report_assignment($1, $2, $3::uuid[], $4) AS draft";

test("only the assignee reports a task that is in progress, within the assigned quantity", async () => {
  const draft = await assign(org.staffA1, 2, false);
  const file = await upload(org.staffA1);
  await assert.rejects(db.as(org.staffA1.caller, REPORT, [draft, 1, [file], null]), /chưa được gửi cho công chức/);
  const task = await assign(org.staffA1);
  await assert.rejects(db.as(org.staffA2.caller, REPORT, [task, 1, [file], null]), NOT_FOUND);
  await assert.rejects(db.as(org.headB.caller, REPORT, [task, 1, [file], null]), NOT_FOUND);
  await assert.rejects(db.as(org.staffA1.caller, REPORT, [task, 3, [file], null]), /không vượt số lượng giao/);
  await assert.rejects(db.as(org.staffA1.caller, REPORT, [task, 0, [file], null]), /lớn hơn 0/);
  const [first] = await db.as(org.staffA1.caller, REPORT, [task, 1, [file], "Bản đầu"]);
  const [second] = await db.as(org.staffA1.caller, REPORT, [task, 2, [file, file], " Đã đủ "]);
  assert.equal(first!.draft, second!.draft);
  const [saved] = await db.owner("SELECT completed_quantity::float AS done, cardinality(files) AS files, note, committed_at FROM work_actions WHERE id = $1", [
    second!.draft,
  ]);
  assert.deepEqual(saved, { done: 2, files: 1, note: "Đã đủ", committed_at: null });
});

test("a report needs a clean file that the civil servant uploaded", async () => {
  const task = await assign(org.staffA2);
  await assert.rejects(db.as(org.staffA2.caller, REPORT, [task, 1, [], null]), /kèm ít nhất một file sản phẩm/);
  const infected = await upload(org.staffA2, "infected", "eicar.pdf");
  await assert.rejects(db.as(org.staffA2.caller, REPORT, [task, 1, [infected], null]), /eicar\.pdf có mã độc/);
  const scanning = await upload(org.staffA2, "pending_scan", "dang-quet.pdf");
  await assert.rejects(db.as(org.staffA2.caller, REPORT, [task, 1, [scanning], null]), /chưa quét mã độc xong/);
  const foreign = await upload(org.staffA1, "clean", "cua-nguoi-khac.pdf");
  await assert.rejects(db.as(org.staffA2.caller, REPORT, [task, 1, [foreign], null]), /Không tìm thấy file/);
  await db.superuser("INSERT INTO core.file_shares (file_id, kind, target) VALUES ($1, 'user', $2)", [foreign, org.staffA2.caller.sub]);
  await assert.rejects(db.as(org.staffA2.caller, REPORT, [task, 1, [foreign], null]), /không do bạn tải lên/);
  const [row] = await db.as(org.staffA2.caller, REPORT, [task, 1, [await upload(org.staffA2)], null]);
  assert.ok(row!.draft);
  const [meeting] = await db.as(
    org.headA.caller,
    `INSERT INTO assignments (period_id, official_id, basis, title, output, hours, quantity, due_on, needs_file)
     VALUES ($1, $2, 'hours', 'Tiếp công dân', 'Buổi tiếp', 4, 1, '2026-11-20', false) RETURNING id`,
    [november, org.staffA2.id],
  );
  await db.flow("UPDATE assignments SET opened_at = now(), stage = 'open', reviewer_id = $2 WHERE id = $1", [meeting!.id, org.headA.id]);
  const [plain] = await db.as(org.staffA2.caller, REPORT, [meeting!.id, 1, [], null]);
  assert.ok(plain!.draft);
});

test("reporting that a task cannot be done needs a reason and keeps its own draft", async () => {
  const task = await assign(org.staffA1);
  await assert.rejects(db.as(org.staffA1.caller, "SELECT report_unable($1, 'Quá bận')", [task]), /Báo không làm được phải ghi lý do dài ít nhất 50 ký tự/);
  await db.as(org.staffA1.caller, "SELECT report_unable($1, $2)", [task, LONG]);
  await db.as(org.staffA1.caller, REPORT, [task, 1, [await upload(org.staffA1)], null]);
  const kinds = await db.owner("SELECT kind FROM work_actions WHERE assignment_id = $1 ORDER BY kind", [task]);
  assert.deepEqual(kinds, [{ kind: "report" }, { kind: "unable" }]);
});

test("only the reviewer reviews a submitted task, after opening every file of the submission", async () => {
  const file = await upload(org.staffA1);
  const task = await submitted(org.staffA1, [file]);
  const review = "SELECT review_assignment($1, $2, $3, $4, $5) AS draft";
  await assert.rejects(db.as(org.headB.caller, review, [task, "approve", null, null, null]), NOT_FOUND);
  await assert.rejects(db.as(org.staffA1.caller, review, [task, "approve", null, null, null]), NOT_FOUND);
  await assert.rejects(db.as(org.headA.caller, review, [task, "approve", null, null, null]), /chưa mở được file sản phẩm/);
  await db.superuser("INSERT INTO core.file_shares (file_id, kind, target) VALUES ($1, 'user', $2)", [file, org.headA.caller.sub]);
  await assert.rejects(db.as(org.headA.caller, review, [task, "done", null, null, null]), /đạt hoặc yêu cầu làm lại/);
  await assert.rejects(db.as(org.headA.caller, review, [task, "rework", "Sửa lại", null, null]), /Yêu cầu làm lại phải ghi lý do dài ít nhất 50 ký tự/);
  await assert.rejects(db.as(org.headA.caller, review, [task, "approve", null, "Mất điện", null]), /Xác nhận chậm do nguyên nhân khách quan phải ghi lý do/);
  const [draft] = await db.as(org.headA.caller, review, [task, "approve", "Đạt yêu cầu", LONG, " "]);
  const [saved] = await db.owner("SELECT outcome, reason, delay_excuse, quality_excuse, actor_id FROM work_actions WHERE id = $1", [draft!.draft]);
  assert.deepEqual(saved, { outcome: "approve", reason: "Đạt yêu cầu", delay_excuse: LONG, quality_excuse: null, actor_id: org.headA.id });
  const open = await assign(org.staffA2);
  await assert.rejects(db.as(org.headA.caller, review, [open, "approve", null, null, null]), /đang được thực hiện/);
});

test("the reviewer transfers a task that cannot be done only to someone they assign, or keeps the assignee with a reason", async () => {
  const task = await assign(org.staffA1);
  await db.flow("UPDATE assignments SET stage = 'unable' WHERE id = $1", [task]);
  const handle = "SELECT handle_unable($1, $2, $3, $4) AS draft";
  await assert.rejects(db.as(org.headA.caller, handle, [task, "keep", "Cố gắng", null]), /Giữ người làm phải ghi lý do dài ít nhất 50 ký tự/);
  await assert.rejects(db.as(org.headA.caller, handle, [task, "transfer", null, org.staffB1.id]), /mà bạn được giao việc/);
  await assert.rejects(db.as(org.headA.caller, handle, [task, "transfer", null, org.staffA1.id]), /mà bạn được giao việc/);
  await assert.rejects(db.as(org.headA.caller, handle, [task, "transfer", null, null]), /mà bạn được giao việc/);
  const [draft] = await db.as(org.headA.caller, handle, [task, "transfer", null, org.staffA2.id]);
  const [kept] = await db.as(org.headA.caller, handle, [task, "keep", LONG, null]);
  assert.equal(draft!.draft, kept!.draft);
  const [saved] = await db.owner("SELECT outcome, new_official_id, reason FROM work_actions WHERE id = $1", [kept!.draft]);
  assert.deepEqual(saved, { outcome: "keep", new_official_id: null, reason: LONG });
});

test("only the reviewer decides a sent request, and a rejection needs a reason", async () => {
  const [request] = await db.as(
    org.staffA1.caller,
    `INSERT INTO work_requests (period_id, official_id, title, output, coefficient, quantity, due_on, reason)
     VALUES ($1, $2, 'Tổng hợp ý kiến góp ý', 'Báo cáo', 2, 1, '2026-11-20', $3) RETURNING id`,
    [november, org.staffA1.id, LONG],
  );
  const decide = "SELECT decide_request($1, $2, $3) AS draft";
  await assert.rejects(db.as(org.headA.caller, decide, [request!.id, "accept", null]), NOT_FOUND);
  await db.flow("UPDATE work_requests SET opened_at = now(), reviewer_id = $2 WHERE id = $1", [request!.id, org.headA.id]);
  await assert.rejects(db.as(org.headB.caller, decide, [request!.id, "accept", null]), NOT_FOUND);
  await assert.rejects(db.as(org.headA.caller, decide, [request!.id, "reject", "Không cần"]), /Từ chối đề xuất phải ghi lý do dài ít nhất 50 ký tự/);
  const [draft] = await db.as(org.headA.caller, decide, [request!.id, "accept", null]);
  const [saved] = await db.owner("SELECT kind, outcome, request_id, assignment_id FROM work_actions WHERE id = $1", [draft!.draft]);
  assert.deepEqual(saved, { kind: "decide", outcome: "accept", request_id: request!.id, assignment_id: null });
});
