// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { approvedCatalog } from "./support/catalog.ts";
import { TestDatabase } from "./support/database.ts";
import { organization, type Organization, type Person } from "./support/fixtures.ts";
import { OUTSIDE_REASON, period } from "./support/work.ts";

let db: TestDatabase;
let org: Organization;
let products: number[];
let october: number;
let november: number;
let future: number;

const REASON = "Đơn vị phối hợp gửi số liệu chậm ba ngày so với kế hoạch đã thống nhất trong tháng";
const SCORES = "INSERT INTO general_scores (period_id, official_id, criterion, self_score) SELECT $1, $2, code, max_points FROM general_criteria";

before(async () => {
  db = await TestDatabase.create();
  org = await organization(db);
  ({ products } = await approvedCatalog(db));
  october = await period(db, 10);
  november = await period(db, 11);
  future = await period(db, 6, 2099);
});

after(async () => {
  await db.drop();
});

async function draft(person: Person, periodId: number, scored = true): Promise<void> {
  await db.as(
    person.caller,
    "INSERT INTO monthly_forms (period_id, official_id, strengths, weaknesses) VALUES ($1, $2, 'Hoàn thành đúng hạn', 'Chưa chủ động báo cáo')",
    [periodId, person.id],
  );
  if (scored) {
    await db.as(person.caller, SCORES, [periodId, person.id]);
  }
}

async function send(person: Person, periodId: number): Promise<void> {
  await db.as(person.caller, "UPDATE monthly_forms SET submitted_at = now() WHERE period_id = $1 AND official_id = $2", [periodId, person.id]);
}

function confirm(evaluator: Person, person: Person, periodId: number): Promise<unknown> {
  return db.as(
    evaluator.caller,
    "UPDATE monthly_forms SET reviewer_comment = 'Hoàn thành tốt nhiệm vụ trong tháng', confirmed_at = now() WHERE period_id = $1 AND official_id = $2",
    [periodId, person.id],
  );
}

async function staged(person: Person, reviewer: Person, stage: string, periodId = november, due = "2026-11-20"): Promise<number> {
  const [row] = await db.flow(
    `INSERT INTO assignments (period_id, official_id, basis, title, output, outside_reason, coefficient, quantity, due_on,
        stage, opened_at, reviewer_id, completed_quantity, completed_on)
     VALUES ($1, $2, 'outside', 'Việc thử', 'Văn bản', $3, 1, 1, $4::date, $5::text, CASE WHEN $5::text <> 'draft' THEN now() END, $6,
        CASE WHEN $5::text = 'submitted' THEN 1 END, CASE WHEN $5::text = 'submitted' THEN $4::date END)
     RETURNING id`,
    [periodId, person.id, OUTSIDE_REASON, due, stage, reviewer.id],
  );
  return Number(row!.id);
}

test("a form is sent from the last day of the period, complete and at the time of the server", async () => {
  await draft(org.staffA1, future);
  await assert.rejects(send(org.staffA1, future), /chỉ gửi được từ ngày cuối của kỳ, ngày 30\/06\/2099/);

  await db.as(org.staffA1.caller, "INSERT INTO monthly_forms (period_id, official_id, strengths) VALUES ($1, $2, 'Hoàn thành đúng hạn')", [
    november,
    org.staffA1.id,
  ]);
  await db.as(org.staffA1.caller, `${SCORES} WHERE code <> 'III.4'`, [november, org.staffA1.id]);
  await assert.rejects(send(org.staffA1, november), /phải ghi ưu điểm và hạn chế, khuyết điểm/);
  await db.as(org.staffA1.caller, "UPDATE monthly_forms SET weaknesses = 'Chưa chủ động báo cáo' WHERE period_id = $1 AND official_id = $2", [
    november,
    org.staffA1.id,
  ]);
  await assert.rejects(send(org.staffA1, november), /còn 1 mục tiêu chí chung chưa tự chấm/);
  await db.as(org.staffA1.caller, "INSERT INTO general_scores (period_id, official_id, criterion, self_score) VALUES ($1, $2, 'III.4', 2.5)", [
    november,
    org.staffA1.id,
  ]);
  const [row] = await db.as(
    org.staffA1.caller,
    `UPDATE monthly_forms SET submitted_at = '2020-01-01' WHERE period_id = $1 AND official_id = $2
     RETURNING abs(extract(epoch FROM submitted_at - now())) < 60 AS server_time`,
    [november, org.staffA1.id],
  );
  assert.equal(row!.server_time, true);
});

test("the evaluator confirms after the period, with a comment, once nothing waits for a decision", async () => {
  await draft(org.staffA2, november);
  await send(org.staffA2, november);
  const waiting = await staged(org.staffA2, org.headA, "submitted");
  await assert.rejects(
    db.as(org.headA.caller, "UPDATE monthly_forms SET confirmed_at = now() WHERE period_id = $1 AND official_id = $2", [november, org.staffA2.id]),
    /Phải ghi ý kiến nhận xét/,
  );
  await assert.rejects(confirm(org.headA, org.staffA2, november), new RegExp(`vì công việc số ${waiting} đang chờ duyệt`));
  await db.flow("UPDATE assignments SET stage = 'approved', approved_at = now() WHERE id = $1", [waiting]);

  const [unsent] = await db.as(
    org.headA.caller,
    "INSERT INTO assignments (period_id, official_id, product_id, title, quantity, due_on) VALUES ($1, $2, $3, 'Soạn công văn', 1, '2026-11-25') RETURNING id",
    [november, org.staffA2.id, products[0]],
  );
  await assert.rejects(confirm(org.headA, org.staffA2, november), new RegExp(`công việc số ${unsent!.id} chưa được gửi cho công chức`));
  await db.as(org.headA.caller, "DELETE FROM assignments WHERE id = $1", [unsent!.id]);

  const [request] = await db.as(
    org.staffA2.caller,
    `INSERT INTO work_requests (period_id, official_id, title, output, coefficient, quantity, due_on, reason)
     VALUES ($1, $2, 'Báo cáo đột xuất', 'Báo cáo', 2, 1, '2026-11-20', $3) RETURNING id`,
    [november, org.staffA2.id, REASON],
  );
  await assert.rejects(confirm(org.headA, org.staffA2, november), new RegExp(`đề xuất số ${request!.id} chưa được duyệt`));
  await db.as(org.staffA2.caller, "DELETE FROM work_requests WHERE id = $1", [request!.id]);

  const [row] = await db.as(
    org.headA.caller,
    `UPDATE monthly_forms SET reviewer_comment = 'Hoàn thành tốt nhiệm vụ', confirmed_at = '2020-01-01'
     WHERE period_id = $1 AND official_id = $2
     RETURNING confirmed_by, abs(extract(epoch FROM confirmed_at - now())) < 60 AS server_time`,
    [november, org.staffA2.id],
  );
  assert.deepEqual(row, { confirmed_by: org.headA.id, server_time: true });

  await draft(org.staffB1, future);
  await db.owner("UPDATE monthly_forms SET submitted_at = '2099-06-30 09:00' WHERE period_id = $1 AND official_id = $2", [future, org.staffB1.id]);
  await assert.rejects(confirm(org.headB, org.staffB1, future), /sau ngày cuối của kỳ, ngày 30\/06\/2099/);
});

test("confirming drops an abandoned report, then the month of that person stands still", async () => {
  const open = await staged(org.staffB1, org.headB, "open");
  await db.as(org.staffB1.caller, "SELECT report_unable($1, $2)", [open, REASON]);
  await draft(org.staffB1, november);
  await send(org.staffB1, november);
  await confirm(org.headB, org.staffB1, november);
  const [left] = await db.owner("SELECT count(*)::int AS n FROM work_actions WHERE assignment_id = $1", [open]);
  assert.equal(left!.n, 0);

  const frozen = /tháng 11\/2026 của Chuyên viên B1 đã được xác nhận/;
  await assert.rejects(db.as(org.staffB1.caller, "SELECT report_unable($1, $2)", [open, REASON]), frozen);
  await assert.rejects(
    db.as(
      org.headB.caller,
      "INSERT INTO assignments (period_id, official_id, product_id, title, quantity, due_on) VALUES ($1, $2, $3, 'Soạn công văn', 1, '2026-11-25')",
      [november, org.staffB1.id, products[0]],
    ),
    frozen,
  );
  await assert.rejects(
    db.as(
      org.staffB1.caller,
      `INSERT INTO work_requests (period_id, official_id, title, output, coefficient, quantity, due_on, reason)
       VALUES ($1, $2, 'Báo cáo đột xuất', 'Báo cáo', 2, 1, '2026-11-20', $3)`,
      [november, org.staffB1.id, REASON],
    ),
    frozen,
  );
  await assert.rejects(db.flow("UPDATE assignments SET rework_count = 1 WHERE id = $1", [open]), frozen);
  await assert.rejects(db.flow("DELETE FROM assignments WHERE id = $1", [open]), frozen);

  const unable = await staged(org.staffA1, org.headA, "unable");
  await assert.rejects(
    db.as(org.headA.caller, "SELECT handle_unable($1, 'transfer', $2, $3)", [unable, REASON, org.staffA2.id]),
    /tháng 11\/2026 của Chuyên viên A2 đã được xác nhận/,
  );
  await db.as(org.headA.caller, "SELECT handle_unable($1, 'keep', $2)", [unable, REASON]);
});

test("a leader's form waits for đ and e and for every form in the scope of d", async () => {
  const members = [org.deputyA, org.staffA2];
  for (const person of [org.headA, ...members]) {
    await draft(person, october);
    await send(person, october);
  }
  await db.as(org.hr.caller, "INSERT INTO absences (official_id, year, month, reason) VALUES ($1, 2026, 10, 'sick')", [org.staffA1.id]);
  await assert.rejects(confirm(org.director, org.headA, october), /vì người đánh giá chưa chấm điểm đ, e/);
  await db.as(org.director.caller, "INSERT INTO leader_assessments (period_id, official_id, organizing, unity) VALUES ($1, $2, 'full', 'full')", [
    october,
    org.headA.id,
  ]);
  await assert.rejects(confirm(org.director, org.headA, october), /vì phiếu của Phó phòng A, người trong phạm vi tính điểm d, chưa được xác nhận/);
  await assert.rejects(confirm(org.headA, org.deputyA, october), /vì người đánh giá chưa chấm điểm đ, e/);
  await db.as(org.headA.caller, "INSERT INTO leader_assessments (period_id, official_id, organizing, unity) VALUES ($1, $2, 'full', 'full')", [
    october,
    org.deputyA.id,
  ]);
  for (const person of members) {
    await confirm(org.headA, person, october);
  }
  await confirm(org.director, org.headA, october);
  await assert.rejects(
    db.as(org.director.caller, "UPDATE leader_assessments SET unity = 'reduced', unity_reason = $3 WHERE period_id = $1 AND official_id = $2", [
      october,
      org.headA.id,
      REASON,
    ]),
    /tháng 10\/2026 của Trưởng phòng A đã được xác nhận/,
  );
});

test("sending, returning and confirming tell the right people, and Telegram gets no name", async () => {
  const before = await db.superuser("SELECT coalesce(max(id), 0)::int AS id FROM core.deliveries");
  const since = Number(before[0]!.id);
  await draft(org.deputyDirector, november);
  await send(org.deputyDirector, november);
  await db.as(org.director.caller, "UPDATE monthly_forms SET submitted_at = NULL WHERE period_id = $1 AND official_id = $2", [
    november,
    org.deputyDirector.id,
  ]);
  await send(org.deputyDirector, november);
  await db.as(org.director.caller, "INSERT INTO leader_assessments (period_id, official_id, organizing, unity) VALUES ($1, $2, 'full', 'full')", [
    november,
    org.deputyDirector.id,
  ]);
  await confirm(org.director, org.deputyDirector, november);

  const notices = await db.superuser(
    "SELECT recipient, title, body FROM core.notifications WHERE dedup_key LIKE $1 ORDER BY created_at",
    [`form:${november}:${org.deputyDirector.id}:%`],
  );
  assert.deepEqual(
    notices.map((row) => [row.recipient, row.title]),
    [
      [org.director.caller.sub, "Có phiếu tháng 11/2026 chờ xác nhận"],
      [org.deputyDirector.caller.sub, "Phiếu tháng 11/2026 được trả lại để sửa"],
      [org.director.caller.sub, "Có phiếu tháng 11/2026 chờ xác nhận"],
      [org.deputyDirector.caller.sub, "Phiếu tháng 11/2026 đã được xác nhận"],
    ],
  );
  assert.match(String(notices.at(-1)!.body), /Giám đốc đã xác nhận phiếu theo dõi, đánh giá tháng 11\/2026 của bạn/);
  const telegram = await db.superuser("SELECT title, body FROM core.deliveries WHERE channel = 'telegram' AND id > $1 ORDER BY id", [since]);
  assert.deepEqual(
    telegram.map((row) => row.title),
    ["Có phiếu tháng 11/2026 chờ xác nhận", "Phiếu tháng 11/2026 được trả lại để sửa", "Có phiếu tháng 11/2026 chờ xác nhận"],
  );
  for (const row of telegram) {
    assert.equal(row.body, null);
  }
  const [live] = await db.superuser("SELECT count(*)::int AS n FROM core.outbox WHERE data ->> 'form' = $1", [
    `${november}:${org.deputyDirector.id}`,
  ]);
  assert.equal(live!.n, 5 * 2);
});

test("changing a self score after the evaluator saved a review drops the confirmed score of that criterion only", async () => {
  const september = await period(db, 9);
  const filter = "period_id = $1 AND official_id = $2";
  const keys = [september, org.staffB1.id];
  await draft(org.staffB1, september);
  await send(org.staffB1, september);
  await db.as(org.headB.caller, `UPDATE general_scores SET confirmed_score = self_score WHERE ${filter}`, keys);
  await db.as(org.headB.caller, `UPDATE general_scores SET confirmed_score = 1.5, adjust_reason = $3 WHERE ${filter} AND criterion = 'II.1'`, [
    ...keys,
    REASON,
  ]);
  await db.as(org.headB.caller, `UPDATE monthly_forms SET submitted_at = NULL WHERE ${filter}`, keys);
  await assert.rejects(
    db.as(org.staffB1.caller, `UPDATE general_scores SET self_score = 2, confirmed_score = 2 WHERE ${filter} AND criterion = 'II.3'`, keys),
    /Công chức không tự xác nhận điểm của mình/,
  );
  await db.as(org.staffB1.caller, `UPDATE general_scores SET self_score = 2 WHERE ${filter} AND criterion IN ('II.1', 'II.2')`, keys);
  const rows = await db.owner(
    `SELECT criterion, self_score::float AS self, confirmed_score::float AS confirmed, adjust_reason AS reason
     FROM general_scores WHERE ${filter} AND criterion IN ('II.1', 'II.2', 'II.3') ORDER BY criterion`,
    keys,
  );
  assert.deepEqual(rows, [
    { criterion: "II.1", self: 2, confirmed: null, reason: null },
    { criterion: "II.2", self: 2, confirmed: null, reason: null },
    { criterion: "II.3", self: 2.5, confirmed: 2.5, reason: null },
  ]);
  await send(org.staffB1, september);
  await confirm(org.headB, org.staffB1, september);
});
