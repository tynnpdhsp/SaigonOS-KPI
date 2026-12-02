// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { type Row, TestDatabase } from "./support/database.ts";
import { organization, type Organization } from "./support/fixtures.ts";

let db: TestDatabase;
let org: Organization;
let specialists: number[];
let year = 2030;

before(async () => {
  db = await TestDatabase.create();
  org = await organization(db);
  const extra: number[] = [];
  for (let i = 1; i <= 6; i++) {
    const [row] = await db.owner(
      `INSERT INTO officials (user_id, full_name, unit_id, job_position_id, title, role, started_on)
       SELECT $1, $2, $3, job_position_id, 'Chuyên viên', 'staff', '2020-01-01' FROM officials WHERE id = $4 RETURNING id`,
      [`u-extra-${i}`, `Chuyên viên bổ sung ${i}`, org.unitA, org.staffA1.id],
    );
    extra.push(Number(row!.id));
  }
  await db.owner("UPDATE officials SET started_on = '2020-01-01'");
  specialists = [org.staffA1.id, org.staffA2.id, org.staffB1.id, org.hr.id, ...extra];
});

after(async () => {
  await db.drop();
});

beforeEach(() => {
  year += 1;
});

async function closedMonths(totals: Map<number, number>, months = 12, skip: Map<number, number> = new Map()): Promise<void> {
  for (let number = 1; number <= months; number++) {
    const [row] = await db.owner("INSERT INTO periods (year, number) VALUES ($1, $2) RETURNING id", [year, number]);
    const id = Number(row!.id);
    const statements: [string, unknown[]][] = [[`SET LOCAL kpi.closing = '${id}'`, []]];
    for (const [official, total] of totals) {
      const value = number <= (skip.get(official) ?? 0) ? null : total;
      statements.push([
        `INSERT INTO period_results (period_id, official_id, unit_id, role, absent, assigned, completed, on_time, quality, total)
         SELECT $1, id, unit_id, role, false, 1, 1, 1, 1, $3 FROM officials WHERE id = $2`,
        [id, official, value],
      ]);
    }
    statements.push(["UPDATE periods SET status = 'closed', closed_at = now(), config_version_id = 1 WHERE id = $1", [id]]);
    await db.ownerTransaction(statements);
  }
}

async function proposals(): Promise<Map<number, Row>> {
  const rows = await db.as(
    org.hr.caller,
    "SELECT official_id, months, average::float, eligible, proposed_level, capped, tied, limited_by_org FROM annual_proposals($1)",
    [year],
  );
  return new Map(rows.map((row) => [Number(row.official_id), row]));
}

function everyoneAt(total: number): Map<number, number> {
  return new Map(specialists.map((id) => [id, total]));
}

test("levels follow the thresholds of Article 20", async () => {
  const totals = everyoneAt(60);
  totals.set(specialists[0]!, 75);
  totals.set(specialists[1]!, 49.9);
  await closedMonths(totals);
  const map = await proposals();
  assert.equal(map.get(specialists[0]!)!.proposed_level, "good");
  assert.equal(map.get(specialists[1]!)!.proposed_level, "fail");
  assert.equal(map.get(specialists[2]!)!.proposed_level, "pass");
});

test("at most one in six of those from 70 points is excellent, so excellent stays within 20 percent of good", async () => {
  const totals = everyoneAt(80);
  totals.set(specialists[0]!, 99);
  totals.set(specialists[1]!, 97);
  totals.set(specialists[2]!, 95);
  await closedMonths(totals);
  const map = await proposals();
  assert.equal(map.get(specialists[0]!)!.proposed_level, "excellent");
  for (const id of [specialists[1]!, specialists[2]!]) {
    assert.deepEqual([map.get(id)!.proposed_level, map.get(id)!.capped, map.get(id)!.tied], ["good", true, false]);
  }
  const excellent = [...map.values()].filter((row) => row.proposed_level === "excellent").length;
  const good = [...map.values()].filter((row) => row.proposed_level === "good").length;
  assert.ok(excellent <= 0.2 * good, `${excellent} xuất sắc so với ${good} tốt`);
});

test("people tied at the edge of the cap are all held back for the leader to decide", async () => {
  const totals = everyoneAt(80);
  totals.set(specialists[0]!, 99);
  totals.set(specialists[1]!, 99);
  await closedMonths(totals);
  const map = await proposals();
  for (const id of [specialists[0]!, specialists[1]!]) {
    assert.deepEqual([map.get(id)!.proposed_level, map.get(id)!.tied], ["good", true]);
  }
});

test("an outstanding organisation may reach 25 percent", async () => {
  const totals = everyoneAt(80);
  totals.set(specialists[0]!, 99);
  totals.set(specialists[1]!, 97);
  totals.set(specialists[2]!, 95);
  await closedMonths(totals);
  await db.owner("INSERT INTO org_ratings (unit_id, year, level, outstanding) VALUES ($1, $2, 'excellent', true)", [org.agency, year]);
  const map = await proposals();
  assert.deepEqual(
    [map.get(specialists[0]!)!.proposed_level, map.get(specialists[1]!)!.proposed_level, map.get(specialists[2]!)!.proposed_level],
    ["excellent", "excellent", "good"],
  );
});

test("fewer than six months gives no rating unless the gap is sick or maternity leave", async () => {
  const totals = everyoneAt(80);
  await closedMonths(totals, 12, new Map([[specialists[0]!, 7], [specialists[1]!, 7]]));
  await db.owner("INSERT INTO absences (official_id, year, month, reason) VALUES ($1, $2, 3, 'maternity')", [specialists[1]!, year]);
  const map = await proposals();
  assert.deepEqual([map.get(specialists[0]!)!.months, map.get(specialists[0]!)!.eligible, map.get(specialists[0]!)!.proposed_level], [5, false, null]);
  assert.deepEqual([map.get(specialists[1]!)!.eligible, map.get(specialists[1]!)!.proposed_level], [true, "good"]);
});

test("discipline in the year means the duties were not completed", async () => {
  const totals = everyoneAt(80);
  totals.set(specialists[0]!, 95);
  await closedMonths(totals);
  await db.owner(
    "INSERT INTO rating_conditions (official_id, year, kind, decided_on, note) VALUES ($1, $2, 'discipline', make_date($2, 6, 1), 'Khiển trách')",
    [specialists[0]!, year],
  );
  const map = await proposals();
  assert.equal(map.get(specialists[0]!)!.proposed_level, "fail");
});

test("a head is not rated above their organisation", async () => {
  const totals = new Map([[org.headA.id, 95], [org.headB.id, 75]]);
  await closedMonths(totals);
  await db.owner("INSERT INTO org_ratings (unit_id, year, level) VALUES ($1, $2, 'pass')", [org.unitA, year]);
  const map = await proposals();
  assert.deepEqual([map.get(org.headA.id)!.proposed_level, map.get(org.headA.id)!.limited_by_org], ["pass", true]);
  assert.deepEqual([map.get(org.headB.id)!.proposed_level, map.get(org.headB.id)!.limited_by_org], ["good", false]);
});

test("annual decisions cite the signed decision, keep every version and nobody decides their own", async () => {
  const insert = `INSERT INTO annual_ratings (official_id, year, level, average, months, decision_number, decision_date)
    VALUES ($1, $2, $3, 80, 12, '125/QĐ-SNV', make_date($2, 12, 20)) RETURNING version, decided_by`;
  const [first] = await db.as(org.director.caller, insert, [org.staffA1.id, year, "good"]);
  const [second] = await db.as(org.director.caller, insert, [org.staffA1.id, year, "excellent"]);
  assert.deepEqual([first, second], [
    { version: 1, decided_by: org.director.id },
    { version: 2, decided_by: org.director.id },
  ]);
  await assert.rejects(db.as(org.director.caller, "UPDATE annual_ratings SET level = 'fail'"), /permission denied/);
  await assert.rejects(db.superuser("UPDATE kpi.annual_ratings SET level = 'fail'"), /chỉ cho phép thêm dòng/);
  await assert.rejects(db.as(org.director.caller, insert, [org.director.id, year, "excellent"]), /Không tự quyết định/);
  await assert.rejects(db.as(org.headA.caller, insert, [org.staffA1.id, year, "good"]), /row-level security/);
  await assert.rejects(
    db.as(
      org.director.caller,
      `INSERT INTO annual_ratings (official_id, year, level, decision_number, decision_date)
       VALUES ($1, $2, 'good', '7/QĐ-SNV', make_date($2 - 1, 12, 31))`,
      [org.staffA2.id, year],
    ),
    /violates check constraint/,
  );
});

test("the head of the managing body rates the agency head, the agency head rates everyone else (Article 10)", async () => {
  const insert = `INSERT INTO annual_ratings (official_id, year, level, average, months, decision_number, decision_date)
    VALUES ($1, $2, 'good', 80, 12, '18/QĐ-UBND', make_date($2, 12, 20)) RETURNING decided_by`;
  const [director] = await db.as(org.superior.caller, insert, [org.director.id, year]);
  assert.equal(director!.decided_by, org.superior.id);
  for (const official of [org.deputyDirector, org.headA, org.deputyA, org.hr]) {
    const [row] = await db.as(org.director.caller, insert, [official.id, year]);
    assert.equal(row!.decided_by, org.director.id);
  }
  const refused = [
    [org.superior, org.staffA1],
    [org.superior, org.deputyDirector],
    [org.deputyDirector, org.staffA1],
    [org.deputyDirector, org.director],
    [org.hr, org.staffA1],
    [org.headA, org.deputyA],
  ] as const;
  for (const [person, official] of refused) {
    await assert.rejects(db.as(person.caller, insert, [official.id, year]), /row-level security/, `${person.caller.sub} → ${official.id}`);
  }
  await assert.rejects(
    db.as({ ...org.director.caller, roles: ["kpi.cong-chuc"] }, insert, [org.staffA1.id, year]),
    /row-level security/,
  );
  assert.ok(!(await proposals()).has(org.superior.id));
});

test("appeals are due seven working days after they are received", async () => {
  const [row] = await db.as(
    org.staffA1.caller,
    "INSERT INTO appeals (official_id, year, content, received_on) VALUES ($1, 2026, 'Đề nghị xem lại điểm tháng 11', '2026-11-20') RETURNING id, due_on::text",
    [org.staffA1.id],
  );
  assert.equal(row!.due_on, "2026-12-02");
  await assert.rejects(
    db.as(org.headA.caller, "UPDATE appeals SET status = 'rejected', response = 'Không' WHERE id = $1", [row!.id]),
    /phải dài ít nhất/,
  );
  await assert.rejects(db.as(org.headA.caller, "UPDATE appeals SET due_on = '2026-12-30' WHERE id = $1", [row!.id]), /không sửa được nội dung/i);
  const [answered] = await db.as(
    org.headA.caller,
    "UPDATE appeals SET status = 'accepted', response = 'Đã tính lại số lần làm lại của việc thứ hai theo biên bản họp của phòng' WHERE id = $1 RETURNING responded_by",
    [row!.id],
  );
  assert.equal(answered!.responded_by, org.headA.id);
});
