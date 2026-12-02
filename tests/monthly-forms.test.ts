// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { approvedCatalog } from "./support/catalog.ts";
import { TestDatabase } from "./support/database.ts";
import { organization, type Organization, type Person } from "./support/fixtures.ts";

let db: TestDatabase;
let org: Organization;
let products: number[];
let november: number;

before(async () => {
  db = await TestDatabase.create();
  org = await organization(db);
  ({ products } = await approvedCatalog(db));
  const [row] = await db.owner("INSERT INTO periods (year, number) VALUES (2026, 11) RETURNING id");
  november = Number(row!.id);
});

after(async () => {
  await db.drop();
});

const REASON = "Chưa chủ động phối hợp với phòng khác khi triển khai nhiệm vụ trong tháng";

test("a civil servant scores Form 01, then the evaluator confirms it", async () => {
  const staff = org.staffA1;
  await db.as(staff.caller, "INSERT INTO monthly_forms (period_id, official_id, strengths, weaknesses) VALUES ($1, $2, 'Hoàn thành đúng hạn', 'Chưa chủ động báo cáo tiến độ')", [
    november,
    staff.id,
  ]);
  await db.as(
    staff.caller,
    `INSERT INTO general_scores (period_id, official_id, criterion, self_score)
     SELECT $1, $2, code, max_points FROM general_criteria`,
    [november, staff.id],
  );
  await assert.rejects(
    db.as(staff.caller, "UPDATE general_scores SET confirmed_score = 5 WHERE official_id = $1 AND criterion = 'I.1'", [staff.id]),
    /không tự xác nhận/,
  );
  await assert.rejects(
    db.as(staff.caller, "UPDATE general_scores SET self_score = 6 WHERE official_id = $1 AND criterion = 'I.1'", [staff.id]),
    /vượt mức tối đa 5.0/,
  );
  await assert.rejects(
    db.as(org.headA.caller, "UPDATE general_scores SET confirmed_score = self_score WHERE official_id = $1", [staff.id]),
    /chưa gửi phiếu/,
  );
  await db.as(staff.caller, "UPDATE monthly_forms SET submitted_at = now() WHERE official_id = $1", [staff.id]);
  await assert.rejects(
    db.as(staff.caller, "UPDATE general_scores SET self_score = 4 WHERE official_id = $1 AND criterion = 'I.1'", [staff.id]),
    /Phiếu đã gửi/,
  );
  await assert.rejects(
    db.as(org.headA.caller, "UPDATE general_scores SET confirmed_score = 2 WHERE official_id = $1 AND criterion = 'II.4'", [staff.id]),
    /phải ghi lý do/,
  );
  await assert.rejects(
    db.as(org.headA.caller, "UPDATE general_scores SET self_score = 1 WHERE official_id = $1 AND criterion = 'II.4'", [staff.id]),
    /không sửa điểm tự chấm/,
  );
  await db.as(org.headA.caller, "UPDATE monthly_forms SET submitted_at = NULL WHERE official_id = $1", [staff.id]);
  await db.as(staff.caller, "UPDATE general_scores SET self_score = 4.5 WHERE official_id = $1 AND criterion = 'I.1'", [staff.id]);
  await db.as(staff.caller, "UPDATE monthly_forms SET submitted_at = now() WHERE official_id = $1", [staff.id]);
  await db.as(org.headA.caller, "UPDATE general_scores SET confirmed_score = self_score WHERE official_id = $1", [staff.id]);
  await db.as(
    org.headA.caller,
    "UPDATE general_scores SET confirmed_score = 2, adjust_reason = $2 WHERE official_id = $1 AND criterion = 'II.4'",
    [staff.id, REASON],
  );
  const [form] = await db.as(
    org.headA.caller,
    "UPDATE monthly_forms SET reviewer_comment = 'Đạt yêu cầu', confirmed_at = now() WHERE official_id = $1 RETURNING confirmed_by",
    [staff.id],
  );
  assert.equal(form!.confirmed_by, org.headA.id);
  const [total] = await db.as(staff.caller, "SELECT sum(confirmed_score)::float AS total FROM general_scores WHERE official_id = $1", [staff.id]);
  assert.equal(total!.total, 29);
  await assert.rejects(
    db.owner("UPDATE general_scores SET confirmed_score = 2.5 WHERE official_id = $1 AND criterion = 'II.4'", [staff.id]),
    /đã được xác nhận/,
  );
  await assert.rejects(db.owner("UPDATE monthly_forms SET reviewer_comment = 'Sửa' WHERE official_id = $1", [staff.id]), /đã được xác nhận/);
});

test("someone else's form cannot be written", async () => {
  await assert.rejects(
    db.as(org.staffA2.caller, "INSERT INTO monthly_forms (period_id, official_id) VALUES ($1, $2)", [november, org.staffA1.id]),
    /row-level security/,
  );
  const rows = await db.as(org.staffA2.caller, "SELECT * FROM general_scores WHERE official_id = $1", [org.staffA1.id]);
  assert.equal(rows.length, 0);
});

test("leaders get the d, đ and e criteria, and 50 percent needs a reason", async () => {
  await assert.rejects(
    db.as(org.headA.caller, "INSERT INTO leader_assessments (period_id, official_id, organizing, unity) VALUES ($1, $2, 'full', 'full')", [
      november,
      org.staffA1.id,
    ]),
    /người đứng đầu và cấp phó/,
  );
  await assert.rejects(
    db.as(org.headA.caller, "INSERT INTO leader_assessments (period_id, official_id, organizing, unity) VALUES ($1, $2, 'reduced', 'full')", [
      november,
      org.deputyA.id,
    ]),
    /phải ghi lý do/,
  );
  const [row] = await db.as(
    org.headA.caller,
    `INSERT INTO leader_assessments (period_id, official_id, organizing, organizing_reason, unity)
     VALUES ($1, $2, 'reduced', $3, 'full') RETURNING assessed_by`,
    [november, org.deputyA.id, REASON],
  );
  assert.equal(row!.assessed_by, org.headA.id);
});

test("the head of the managing body records for the agency head and personnel staff no longer do", async () => {
  const assess = (person: Person, official: Person) =>
    db.as(person.caller, "INSERT INTO leader_assessments (period_id, official_id, organizing, unity) VALUES ($1, $2, 'full', 'full')", [
      november,
      official.id,
    ]);
  const assign = (person: Person) =>
    db.as(
      person.caller,
      `INSERT INTO assignments (period_id, official_id, product_id, title, quantity, due_on)
       VALUES ($1, $2, $3, 'Chủ trì giao ban tháng', 1, '2026-11-30') RETURNING assigned_by`,
      [november, org.director.id, products[3]],
    );
  await assert.rejects(assess(org.hr, org.director), /row-level security/);
  await assert.rejects(assign(org.hr), /row-level security/);
  await assess(org.superior, org.director);
  const [row] = await assign(org.superior);
  assert.equal(row!.assigned_by, org.superior.id);
  await assert.rejects(assess(org.superior, org.headB), /row-level security/);
});

test("absences and rating conditions are kept by personnel staff and stay private", async () => {
  await db.as(org.hr.caller, "INSERT INTO absences (official_id, year, month, reason) VALUES ($1, 2026, 3, 'maternity')", [org.staffA1.id]);
  await db.as(
    org.hr.caller,
    "INSERT INTO rating_conditions (official_id, year, kind, decided_on, note) VALUES ($1, 2026, 'discipline', '2026-06-01', 'Khiển trách')",
    [org.staffB1.id],
  );
  await assert.rejects(
    db.as(
      org.hr.caller,
      "INSERT INTO rating_conditions (official_id, year, kind, decided_on, note) VALUES ($1, 2026, 'corruption', '2026-06-01', 'Thử')",
      [org.staffA2.id],
    ),
    /lãnh đạo, quản lý/,
  );
  await assert.rejects(
    db.as(org.headB.caller, "INSERT INTO absences (official_id, year, month, reason) VALUES ($1, 2026, 4, 'sick')", [org.staffB1.id]),
    /row-level security/,
  );
  const [own] = await db.as(org.staffB1.caller, "SELECT count(*)::int AS n FROM rating_conditions");
  const [other] = await db.as(org.staffA1.caller, "SELECT count(*)::int AS n FROM rating_conditions");
  assert.deepEqual([own!.n, other!.n], [1, 0]);
});
