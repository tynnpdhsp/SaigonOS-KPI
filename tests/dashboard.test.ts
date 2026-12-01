// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { type Row, TestDatabase } from "./support/database.ts";
import { organization, type Organization, type Person } from "./support/fixtures.ts";
import { confirmForms, general, leader, OUTSIDE_REASON, period, task } from "./support/work.ts";

let db: TestDatabase;
let org: Organization;
let everyone: Person[];
let july: number;
let august: number;
let november: number;
let current: { id: number; label: string; from: string };

before(async () => {
  db = await TestDatabase.create();
  org = await organization(db);
  everyone = [org.director, org.deputyDirector, org.headA, org.deputyA, org.staffA1, org.staffA2, org.headB, org.staffB1, org.hr];
  july = await period(db, 7);
  august = await period(db, 8);
  november = await period(db, 11);
  const [now] = await db.owner(
    `SELECT CASE WHEN extract(month FROM current_date) = 12 AND extract(day FROM current_date) > 15 THEN extract(year FROM current_date)::int + 1
                 ELSE extract(year FROM current_date)::int END AS year,
            CASE WHEN extract(month FROM current_date) = 12 AND extract(day FROM current_date) > 15 THEN 1
                 ELSE extract(month FROM current_date)::int END AS month`,
  );
  const id = await period(db, Number(now!.month), Number(now!.year));
  const [span] = await db.owner("SELECT due_from::text AS from, period_label(id) AS label FROM periods WHERE id = $1", [id]);
  current = { id, label: String(span!.label), from: String(span!.from) };
});

after(async () => {
  await db.drop();
});

async function closeJuly(): Promise<void> {
  for (const person of everyone) {
    await task(db, july, person.id, { coefficient: 1, quantity: 1, due: "2026-07-15", done: 1, doneOn: "2026-07-15" });
    await general(db, july, person.id);
    if (![org.staffA1, org.staffA2, org.staffB1, org.hr].includes(person)) {
      await leader(db, july, person.id);
    }
  }
  await task(db, july, org.staffA1.id, { coefficient: 2, quantity: 1, due: "2026-07-20", done: 1, doneOn: "2026-07-24", rework: 1 });
  await task(db, july, org.staffA2.id, { coefficient: 4, quantity: 2, due: "2026-07-20" });
  await task(db, july, org.staffB1.id, { coefficient: 1, quantity: 1, due: "2026-07-22", transferred: true });
  await db.owner("UPDATE general_scores SET self_score = 0, confirmed_score = 0 WHERE period_id = $1 AND official_id = $2", [july, org.staffA2.id]);
  await db.flow(
    `UPDATE assignments SET stage = 'open', opened_at = now() WHERE period_id = $1 AND official_id = $2 AND approved_at IS NULL`,
    [july, org.staffA2.id],
  );
  await confirmForms(db, july, org.hr.id);
  await db.as(org.hr.caller, "SELECT close_period($1)", [july]);
}

function summaryOf(rows: Row[]): Row {
  return rows[0]!;
}

test("only personnel staff and leaders open the dashboard", async () => {
  for (const person of [org.staffA1, org.headA]) {
    await assert.rejects(db.as(person.caller, "SELECT * FROM dashboard_summary($1)", [july]), /Chỉ tổ chức cán bộ và lãnh đạo/);
    await assert.rejects(db.as(person.caller, "SELECT * FROM dashboard_people($1)", [july]), /Chỉ tổ chức cán bộ và lãnh đạo/);
    await assert.rejects(db.as(person.caller, "SELECT * FROM dashboard_trend(2026)"), /Chỉ tổ chức cán bộ và lãnh đạo/);
  }
  await assert.rejects(db.as(org.staffA1.caller, "SELECT * FROM leading_indicators($1)", [november]), /Chỉ trưởng phòng, tổ chức cán bộ và lãnh đạo/);
  await db.as(org.director.caller, "SELECT * FROM dashboard_summary($1)", [july]);
  await db.as(org.hr.caller, "SELECT * FROM dashboard_summary($1)", [july]);
});

test("every number of a closed month matches a direct query on the stored results and tasks", async () => {
  await closeJuly();
  const [summary] = await db.as(
    org.hr.caller,
    `SELECT closed, officials, scored, average::float, tasks, late_tasks, late_rate::float, below_pass, excellent, good, pass, fail
     FROM dashboard_summary($1)`,
    [july],
  );
  const [direct] = await db.owner(
    `SELECT true AS closed,
        (SELECT count(*)::int FROM period_results WHERE period_id = $1) AS officials,
        (SELECT count(total)::int FROM period_results WHERE period_id = $1) AS scored,
        (SELECT avg(total)::float FROM period_results WHERE period_id = $1) AS average,
        (SELECT count(*)::int FROM assignments WHERE period_id = $1 AND stage NOT IN ('draft', 'transferred')) AS tasks,
        (SELECT count(*)::int FROM assignments WHERE period_id = $1 AND stage NOT IN ('draft', 'transferred')
            AND ((stage IN ('approved', 'submitted') AND completed_on > due_on) OR (stage NOT IN ('approved', 'submitted') AND due_on < current_date))
        ) AS late_tasks,
        (SELECT count(*)::int FROM period_results WHERE period_id = $1 AND total < 50) AS below_pass,
        (SELECT count(*)::int FROM period_results WHERE period_id = $1 AND total >= 90) AS excellent,
        (SELECT count(*)::int FROM period_results WHERE period_id = $1 AND total >= 70 AND total < 90) AS good,
        (SELECT count(*)::int FROM period_results WHERE period_id = $1 AND total >= 50 AND total < 70) AS pass,
        (SELECT count(*)::int FROM period_results WHERE period_id = $1 AND total < 50) AS fail`,
    [july],
  );
  assert.deepEqual({ ...summary, late_rate: undefined }, { ...direct, late_rate: undefined });
  assert.equal(summary!.late_rate, Number(direct!.late_tasks) / Number(direct!.tasks));
  assert.deepEqual([summary!.officials, summary!.tasks, summary!.late_tasks, summary!.below_pass], [9, 11, 2, 1]);

  const unitA = summaryOf(await db.as(org.hr.caller, "SELECT officials, scored FROM dashboard_summary($1, $2)", [july, org.unitA]));
  assert.deepEqual(unitA, { officials: 4, scored: 4 });
  const [position] = await db.owner("SELECT job_position_id AS id FROM officials WHERE id = $1", [org.staffA1.id]);
  const specialists = await db.as(org.director.caller, "SELECT official_id FROM dashboard_people($1, NULL, $2)", [july, position!.id]);
  assert.deepEqual(
    specialists.map((row) => row.official_id),
    [org.staffA1.id, org.staffA2.id, org.staffB1.id, org.hr.id],
  );
  const [person] = await db.as(org.hr.caller, "SELECT total::float, score_level, tasks, late_tasks FROM dashboard_people($1) WHERE official_id = $2", [
    july,
    org.staffA2.id,
  ]);
  const [stored] = await db.owner("SELECT total::float, score_level FROM period_results WHERE period_id = $1 AND official_id = $2", [
    july,
    org.staffA2.id,
  ]);
  assert.deepEqual(person, { ...stored, tasks: 2, late_tasks: 1 });
});

test("the trend gives each department its average month by month, closed or still open", async () => {
  for (const person of [org.headA, org.staffA1]) {
    await task(db, august, person.id, { coefficient: 1, quantity: 1, due: "2026-08-14", done: 1, doneOn: "2026-08-14" });
    await general(db, august, person.id, { "I.1": 0 });
  }
  const rows = await db.as(org.hr.caller, "SELECT period_id, closed, department_id, average::float, scored FROM dashboard_trend(2026)");
  const julyRows = rows.filter((row) => row.period_id === july);
  assert.deepEqual(
    julyRows.map((row) => row.department_id),
    [org.agency, org.unitA, org.unitB],
  );
  const [stored] = await db.owner(
    "SELECT avg(total)::float AS average, count(total)::int AS scored FROM period_results WHERE period_id = $1 AND unit_id = $2",
    [july, org.unitA],
  );
  assert.deepEqual(
    julyRows.find((row) => row.department_id === org.unitA),
    { period_id: july, closed: true, department_id: org.unitA, average: stored!.average, scored: stored!.scored },
  );
  const augustA = rows.find((row) => row.period_id === august && row.department_id === org.unitA)!;
  assert.deepEqual([augustA.closed, augustA.scored], [false, 1]);
});

test("leading indicators show work in progress of the people one may see", async () => {
  const late = await task(db, november, org.staffB1.id, { coefficient: 1, quantity: 1, due: "2026-11-20" });
  await db.flow("UPDATE assignments SET stage = 'open', opened_at = now() WHERE id = $1", [late]);
  const [waiting] = await db.flow(
    `INSERT INTO assignments (period_id, official_id, basis, title, output, outside_reason, coefficient, quantity, due_on,
        stage, opened_at, reviewer_id, completed_quantity, completed_on)
     VALUES ($1, $2, 'outside', 'Việc thử', 'Văn bản', $3, 1, 1, '2026-11-25', 'submitted', now(), $4, 1, '2026-11-24') RETURNING id`,
    [november, org.staffB1.id, OUTSIDE_REASON, org.headB.id],
  );
  assert.ok(waiting);
  const rows = await db.as(org.headB.caller, "SELECT official_id, open_tasks, overdue, waiting, projected::float, at_risk FROM leading_indicators($1)", [
    november,
  ]);
  assert.deepEqual(
    rows.map((row) => row.official_id),
    [org.headB.id, org.staffB1.id],
  );
  const own = rows.find((row) => row.official_id === org.staffB1.id)!;
  assert.deepEqual(own, { official_id: org.staffB1.id, open_tasks: 1, overdue: 1, waiting: 1, projected: 30, at_risk: true });
  await assert.rejects(db.as(org.hr.caller, "SELECT * FROM leading_indicators($1)", [july]), /chỉ có ở kỳ chưa chốt/);
});

test("people heading below 50 points and their evaluator are told once, in the app only", async () => {
  const from = current.from;
  const doneOn = await db.owner("SELECT ($1::date + 5)::text AS day", [from]);
  await task(db, current.id, org.staffA1.id, { coefficient: 1, quantity: 1, due: from, done: 0.5, doneOn: String(doneOn[0]!.day), rework: 4 });
  const [today] = await db.owner("SELECT current_date::text AS day");
  const soon = await task(db, current.id, org.staffA2.id, { coefficient: 1, quantity: 1, due: String(today!.day) });
  await db.flow("UPDATE assignments SET stage = 'open', opened_at = now() WHERE id = $1", [soon]);

  const [warned] = await db.owner("SELECT warn_risks($1) AS n", [current.id]);
  assert.equal(warned!.n, 1);
  await db.owner("SELECT warn_risks($1)", [current.id]);
  const notices = await db.superuser("SELECT recipient, title, link FROM core.notifications WHERE dedup_key = $1 ORDER BY recipient", [
    `risk:${current.id}:${org.staffA1.id}`,
  ]);
  assert.deepEqual(notices, [
    { recipient: org.headA.caller.sub, title: `Chuyên viên A1 có nguy cơ dưới 50 điểm ${current.label}`, link: "/apps/kpi/progress" },
    { recipient: org.staffA1.caller.sub, title: `Điểm ${current.label} có nguy cơ dưới 50 điểm`, link: "/apps/kpi/my-tasks" },
  ]);
  const [telegram] = await db.superuser("SELECT count(*)::int AS n FROM core.deliveries WHERE dedup_key LIKE 'risk:%'");
  assert.equal(telegram!.n, 0);

  const [row] = await db.as(org.headA.caller, "SELECT due_soon, projected FROM leading_indicators($1) WHERE official_id = $2", [current.id, org.staffA2.id]);
  assert.deepEqual(row, { due_soon: 1, projected: null });
  await db.flow("UPDATE assignments SET stage = 'approved', approved_at = now(), completed_quantity = 0.1, completed_on = current_date + 9, rework_count = 3 WHERE id = $1", [
    soon,
  ]);
  const [moved] = await db.superuser("SELECT count(*)::int AS n FROM core.notifications WHERE dedup_key = $1", [`risk:${current.id}:${org.staffA2.id}`]);
  assert.equal(moved!.n, 2, "an update of a task checks the forecast of its owner again");
});

test("each change of a score tells the dashboards once per statement", async () => {
  const [before] = await db.superuser("SELECT coalesce(max(id), 0)::int AS id FROM core.outbox");
  await db.flow("UPDATE assignments SET rework_count = rework_count WHERE period_id = $1", [november]);
  const rows = await db.superuser("SELECT channel, data FROM core.outbox WHERE id > $1 AND data ? 'scores' ORDER BY channel", [before!.id]);
  assert.deepEqual(rows, [
    { channel: "role:kpi.lanh-dao", data: { scores: november } },
    { channel: "role:kpi.to-chuc-can-bo", data: { scores: november } },
  ]);
});
