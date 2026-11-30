// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { type Caller, type Row, TestDatabase } from "./support/database.ts";
import { organization, type Organization, type Person } from "./support/fixtures.ts";
import { general, HANDBOOK_TASKS, leader, period, task } from "./support/work.ts";

let db: TestDatabase;
let org: Organization;

before(async () => {
  db = await TestDatabase.create();
  org = await organization(db);
});

after(async () => {
  await db.drop();
});

async function scores(periodId: number, caller: Caller = org.hr.caller): Promise<Map<number, Row>> {
  const rows = await db.as(
    caller,
    `SELECT official_id, a::float, b::float, c::float, d::float, dd::float, e::float, result_rate::float,
        result_points::float, general_points::float, total::float
     FROM period_scores($1)`,
    [periodId],
  );
  return new Map(rows.map((row) => [Number(row.official_id), row]));
}

function near(actual: unknown, expected: number, tolerance = 0.001): void {
  assert.ok(typeof actual === "number" && Math.abs(actual - expected) < tolerance, `${actual} != ${expected}`);
}

async function fullMonth(periodId: number, person: Person, evaluator: Person | null, due: string): Promise<void> {
  await task(db, periodId, person.id, { coefficient: 1, quantity: 1, due, done: 1, doneOn: due });
  await general(db, periodId, person.id, evaluator?.id ?? org.hr.id);
}

test("the worked example of the handbook gives 89.6, 68.8, 41.7, 66.7 and 76.7", async () => {
  const november = await period(db, 11);
  for (const spec of HANDBOOK_TASKS) {
    await task(db, november, org.staffA1.id, spec);
  }
  await general(db, november, org.staffA1.id, org.headA.id);
  const row = (await scores(november)).get(org.staffA1.id)!;
  near(row.a, 0.8964, 0.0001);
  near(row.b, 0.6878, 0.0001);
  near(row.c, 0.4173, 0.0001);
  near(row.result_rate, 0.6672, 0.0001);
  near(row.result_points, 46.70, 0.01);
  near(row.total, 76.70, 0.01);
  assert.equal(row.d, null);
});

test("deductions stop at zero and excused reasons remove them", async () => {
  const september = await period(db, 9);
  await task(db, september, org.staffA2.id, { coefficient: 1, quantity: 1, due: "2026-09-10", done: 1, doneOn: "2026-09-15", rework: 5 });
  await task(db, september, org.staffB1.id, {
    coefficient: 1,
    quantity: 1,
    due: "2026-09-10",
    done: 1,
    doneOn: "2026-09-15",
    rework: 2,
    delayExcuse: "Hệ thống văn bản điện tử ngừng hoạt động nhiều ngày",
    qualityExcuse: "Văn bản gốc của cơ quan khác bị sai, đã có xác nhận",
  });
  const map = await scores(september);
  assert.deepEqual([map.get(org.staffA2.id)!.b, map.get(org.staffA2.id)!.c], [0, 0]);
  assert.deepEqual([map.get(org.staffB1.id)!.b, map.get(org.staffB1.id)!.c], [1, 1]);
});

test("a transferred task stays in the total of its first owner and counts as extra for the receiver", async () => {
  const august = await period(db, 8);
  await task(db, august, org.staffA1.id, { coefficient: 2, quantity: 1, due: "2026-08-10", done: 1, doneOn: "2026-08-10" });
  const moved = await task(db, august, org.staffA1.id, { coefficient: 2, quantity: 1, due: "2026-08-20", transferred: true });
  await task(db, august, org.staffA2.id, { coefficient: 1, quantity: 2, due: "2026-08-20", done: 2, doneOn: "2026-08-20" });
  await task(db, august, org.staffA2.id, {
    coefficient: 2,
    quantity: 1,
    due: "2026-08-20",
    kind: "extra",
    transferredFrom: moved,
    done: 1,
    doneOn: "2026-08-20",
  });
  await task(db, august, org.staffA2.id, { coefficient: 4, quantity: 1, due: "2026-08-25", kind: "adhoc", done: 1, doneOn: "2026-08-25" });
  for (const person of [org.staffA1, org.staffA2]) {
    await general(db, august, person.id, org.headA.id);
  }
  const map = await scores(august);
  near(map.get(org.staffA1.id)!.a, 0.5);
  near(map.get(org.staffA2.id)!.a, 4);
  near(map.get(org.staffA2.id)!.result_points, 70);
  near(map.get(org.staffA2.id)!.total, 100);
});

test("leaders divide by six and d drops to 50 percent when someone is below 50 points", async () => {
  const october = await period(db, 10);
  for (const spec of HANDBOOK_TASKS) {
    await task(db, october, org.headA.id, { ...spec, due: spec.due.replace("-11-", "-10-"), doneOn: spec.doneOn!.replace("-11-", "-10-") });
  }
  await general(db, october, org.headA.id, org.director.id);
  await leader(db, october, org.headA.id, "reduced", "full");
  await fullMonth(october, org.staffA1, org.headA, "2026-10-20");
  await fullMonth(october, org.deputyA, org.headA, "2026-10-20");
  await leader(db, october, org.deputyA.id);
  await task(db, october, org.staffA2.id, { coefficient: 1, quantity: 1, due: "2026-10-20", done: 1, doneOn: "2026-10-20" });
  let row = (await scores(october)).get(org.headA.id)!;
  assert.equal(row.d, null, "d waits until every member has a score");
  await general(db, october, org.staffA2.id, org.headA.id);
  row = (await scores(october)).get(org.headA.id)!;
  assert.equal(row.d, 1);
  assert.equal(row.dd, 0.5);
  near(row.result_rate, (0.8964 + 0.6878 + 0.4173 + 1 + 0.5 + 1) / 6, 0.0001);
  near(row.total, 30 + 70 * ((0.8964 + 0.6878 + 0.4173 + 2.5) / 6), 0.01);

  const july = await period(db, 7);
  await task(db, july, org.staffA2.id, { coefficient: 1, quantity: 1, due: "2026-07-20" });
  await general(db, july, org.staffA2.id, org.headA.id, { "I.1": 0, "I.2": 0 });
  await fullMonth(july, org.staffA1, org.headA, "2026-07-20");
  await fullMonth(july, org.deputyA, org.headA, "2026-07-20");
  await leader(db, july, org.deputyA.id);
  await fullMonth(july, org.headA, org.director, "2026-07-20");
  await leader(db, july, org.headA.id);
  const map = await scores(july);
  near(map.get(org.staffA2.id)!.total, 20);
  assert.equal(map.get(org.headA.id)!.d, 0.5);
  assert.equal(map.get(org.deputyA.id)!.d, 1, "a deputy without supervised people keeps 100 percent");
});

test("missing data gives no result instead of full points", async () => {
  const april = await period(db, 4);
  await general(db, april, org.staffB1.id, org.headB.id);
  await task(db, april, org.headB.id, { coefficient: 1, quantity: 1, due: "2026-04-20", done: 1, doneOn: "2026-04-20" });
  await general(db, april, org.headB.id, org.director.id);
  const map = await scores(april);
  assert.deepEqual([map.get(org.staffB1.id)!.result_points, map.get(org.staffB1.id)!.total], [null, null]);
  assert.deepEqual([map.get(org.headB.id)!.dd, map.get(org.headB.id)!.total], [null, null]);
});

test("each person sees only the scores they may see", async () => {
  const [november] = await db.owner("SELECT id FROM periods WHERE number = 11");
  const own = await scores(Number(november!.id), org.staffA2.caller);
  assert.deepEqual([...own.keys()], [org.staffA2.id]);
  const department = await scores(Number(november!.id), org.headB.caller);
  assert.deepEqual([...department.keys()].sort(), [org.headB.id, org.staffB1.id].sort());
  await assert.rejects(db.as(org.hr.caller, "SELECT * FROM compute_scores($1)", [november!.id]), /permission denied/);
});

test("closing a month freezes its results, even against direct changes in the database", async () => {
  const june = await period(db, 6);
  const everyone = [org.director, org.deputyDirector, org.headA, org.deputyA, org.staffA1, org.staffA2, org.headB, org.staffB1, org.hr];
  for (const person of everyone) {
    const [evaluator] = await db.owner("SELECT evaluator_of($1) AS id", [person.id]);
    await task(db, june, person.id, { coefficient: 1, quantity: 1, due: "2026-06-15", done: 1, doneOn: "2026-06-15" });
    await general(db, june, person.id, Number(evaluator!.id ?? org.hr.id));
  }
  await assert.rejects(db.as(org.hr.caller, "SELECT close_period($1)", [june]), /chưa đủ dữ liệu/);
  for (const person of [org.director, org.deputyDirector, org.headA, org.deputyA, org.headB]) {
    await leader(db, june, person.id);
  }
  await assert.rejects(db.as(org.headA.caller, "SELECT close_period($1)", [june]), /Chỉ tổ chức cán bộ/);
  const [closed] = await db.as(org.hr.caller, "SELECT close_period($1) AS n", [june]);
  assert.equal(closed!.n, everyone.length);
  const [state] = await db.owner("SELECT status, closed_by, config_version_id FROM periods WHERE id = $1", [june]);
  const [current] = await db.owner("SELECT id FROM current_config()");
  assert.deepEqual(state, { status: "closed", closed_by: org.hr.caller.sub, config_version_id: current!.id });

  await assert.rejects(
    db.as(org.headA.caller, "UPDATE assignments SET rework_count = 3 WHERE period_id = $1 AND official_id = $2", [june, org.staffA1.id]),
    /Kỳ đã chốt/,
  );
  await assert.rejects(
    db.superuser("UPDATE kpi.general_scores SET confirmed_score = 0 WHERE period_id = $1", [june]),
    /Kỳ đã chốt/,
  );
  await assert.rejects(db.superuser("DELETE FROM kpi.assignments WHERE period_id = $1", [june]), /Kỳ đã chốt/);
  await assert.rejects(db.superuser("UPDATE kpi.period_results SET total = 100 WHERE period_id = $1", [june]), /chỉ cho phép thêm dòng/);
  await assert.rejects(db.superuser("UPDATE kpi.periods SET status = 'open' WHERE id = $1", [june]), /đã chốt/);
  await assert.rejects(
    db.superuser("INSERT INTO kpi.period_results SELECT * FROM kpi.period_results WHERE period_id = $1", [june]),
    /chỉ được ghi khi chốt kỳ/,
  );

  const before = (await scores(june)).get(org.headA.id)!;
  await db.owner("UPDATE officials SET role = 'staff' WHERE id = $1", [org.headA.id]);
  const frozen = (await scores(june)).get(org.headA.id)!;
  await db.owner("UPDATE officials SET role = 'head' WHERE id = $1", [org.headA.id]);
  assert.deepEqual(frozen, before);
  assert.equal(frozen.total, 100);
});

test("quarter, half-year and year results average the closed months", async () => {
  const may = await period(db, 5);
  const everyone = [org.director, org.deputyDirector, org.headA, org.deputyA, org.staffA1, org.staffA2, org.headB, org.staffB1, org.hr];
  for (const person of everyone) {
    const [evaluator] = await db.owner("SELECT evaluator_of($1) AS id", [person.id]);
    await task(db, may, person.id, { coefficient: 1, quantity: 2, due: "2026-05-15", done: 1, doneOn: "2026-05-15" });
    await general(db, may, person.id, Number(evaluator!.id ?? org.hr.id));
    if (person !== org.staffA1 && person !== org.staffA2 && person !== org.staffB1 && person !== org.hr) {
      await leader(db, may, person.id);
    }
  }
  await db.as(org.hr.caller, "SELECT close_period($1)", [may]);
  const [row] = await db.as(
    org.staffA1.caller,
    "SELECT periods, average::float FROM average_results(2026, 4, 6) WHERE official_id = $1",
    [org.staffA1.id],
  );
  assert.deepEqual(row, { periods: 2, average: (100 + 65) / 2 });
});
