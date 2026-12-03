// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { type Row, TestDatabase } from "./support/database.ts";
import { organization, type Organization } from "./support/fixtures.ts";
import { closeMonths, decideYear, openAppeal } from "./support/results.ts";

let db: TestDatabase;
let org: Organization;
let october: number;
const YEAR = 2032;
const ANSWER = "Sản phẩm thứ hai phải làm lại do phòng bạn đổi yêu cầu sau khi giao việc, nên không tính lần làm lại này";
const DECIDE = "SELECT decide_appeal($1, $2, $3, $4, $5) AS id";

async function lake(view: string, where: string, values: unknown[]): Promise<Row[]> {
  await db.client.query("BEGIN");
  try {
    await db.client.query("SET LOCAL ROLE lake");
    const result = await db.client.query(`SELECT * FROM kpi.${view} WHERE ${where}`, values);
    await db.client.query("COMMIT");
    return result.rows as Row[];
  } catch (error) {
    await db.client.query("ROLLBACK");
    throw error;
  }
}

before(async () => {
  db = await TestDatabase.create();
  org = await organization(db);
  await db.owner("UPDATE officials SET started_on = '2020-01-01'");
  const everyone = [org.director, org.deputyDirector, org.headA, org.deputyA, org.staffA1, org.staffA2, org.headB, org.staffB1, org.hr];
  october = (await closeMonths(db, YEAR, [5, 6, 7, 8, 9, 10], new Map(everyone.map((person) => [person.id, 80])))).at(-1)!;
  await db.superuser("GRANT USAGE ON SCHEMA kpi TO lake");
  await db.superuser("GRANT SELECT ON kpi.period_snapshot, kpi.revision_snapshot TO lake");
});

after(async () => {
  await db.drop();
});

test("an accepted appeal on a month adds a new version, keeps the old one and every total uses the new one", async () => {
  const id = await openAppeal(db, "u-staffA1", org.staffA1.id, { period: october });
  const [decided] = await db.as(org.headA.caller, DECIDE, [id, true, ANSWER, 28, 60]);
  assert.equal(decided!.id, id);
  const [revision] = await db.owner(
    "SELECT version, general_points::float, result_points::float, total::float, score_level, reason, decided_by FROM result_revisions WHERE appeal_id = $1",
    [id],
  );
  assert.deepEqual(revision, {
    version: 2,
    general_points: 28,
    result_points: 60,
    total: 88,
    score_level: "good",
    reason: ANSWER,
    decided_by: org.headA.id,
  });
  const [original] = await db.owner("SELECT total::float FROM period_results WHERE period_id = $1 AND official_id = $2", [october, org.staffA1.id]);
  assert.equal(original!.total, 80);
  const [appeal] = await db.owner("SELECT status, response, responded_by FROM appeals WHERE id = $1", [id]);
  assert.deepEqual(appeal, { status: "accepted", response: ANSWER, responded_by: org.headA.id });

  const [current] = await db.as(org.staffA1.caller, "SELECT total::float, version FROM current_results WHERE period_id = $1", [october]);
  assert.deepEqual(current, { total: 88, version: 2 });
  const [score] = await db.as(org.staffA1.caller, "SELECT total::float FROM period_scores($1)", [october]);
  assert.equal(score!.total, 88);
  const yearly = (80 * 5 + 88) / 6;
  const summary = await db.as(
    org.staffA1.caller,
    "SELECT part, number, round(average, 4)::float AS average FROM results_summary($1) WHERE (part, number) IN (('month', 10), ('year', 1))",
    [YEAR],
  );
  assert.deepEqual(summary.map((row) => [row.part, row.average]), [["month", 88], ["year", Number(yearly.toFixed(4))]]);
  const [average] = await db.as(org.staffA1.caller, "SELECT round(average, 4)::float AS average FROM average_results($1, 1, 12)", [YEAR]);
  assert.equal(average!.average, Number(yearly.toFixed(4)));
  const [dashboard] = await db.as(org.hr.caller, "SELECT total::float FROM dashboard_people($1) WHERE official_id = $2", [october, org.staffA1.id]);
  assert.equal(dashboard!.total, 88);
  const [proposal] = await db.as(
    org.hr.caller,
    "SELECT round(average, 4)::float AS average FROM annual_proposals($1) WHERE official_id = $2",
    [YEAR, org.staffA1.id],
  );
  assert.equal(proposal!.average, Number(yearly.toFixed(4)));

  const [notice] = await db.superuser("SELECT title, body FROM core.notifications WHERE recipient = 'u-staffA1' AND dedup_key = $1", [`appeal:${id}:decided`]);
  assert.equal(notice!.title, `Kiến nghị số ${id} đã được giải quyết`);
  assert.match(String(notice!.body), /kết quả tháng 10\/2032 được chấp nhận\. Trả lời của Trưởng phòng A: Sản phẩm thứ hai/);
});

test("the lake keeps the closed month as it was and gets the new version in the month of the decision", async () => {
  const kept = await lake("period_snapshot", "period_id = $1 AND official_id = $2", [october, org.staffA1.id]);
  assert.equal(Number(kept[0]!.total), 80);
  const revised = await lake("revision_snapshot", "official_id = $1", [org.staffA1.id]);
  assert.equal(revised.length, 1);
  assert.deepEqual([revised[0]!.year, revised[0]!.number, Number(revised[0]!.total), revised[0]!.version], [YEAR, 10, 88, 2]);
  assert.ok(revised[0]!.decided_at instanceof Date);
  await assert.rejects(db.as(org.hr.caller, "SELECT * FROM revision_snapshot"), /permission denied/);
});

test("only the evaluator decides a month appeal, once, with a reason and with points that differ", async () => {
  const id = await openAppeal(db, "u-staffA2", org.staffA2.id, { period: october });
  for (const person of [org.director, org.hr]) {
    await assert.rejects(db.as(person.caller, DECIDE, [id, false, ANSWER, null, null]), /Chỉ Trưởng phòng A giải quyết được/, person.caller.sub);
  }
  for (const person of [org.headB, org.staffB1]) {
    await assert.rejects(db.as(person.caller, DECIDE, [id, false, ANSWER, null, null]), /Không có kiến nghị/, person.caller.sub);
  }
  await assert.rejects(db.as(org.headA.caller, DECIDE, [id, true, ANSWER, null, null]), /phải ghi điểm tiêu chí chung/);
  await assert.rejects(db.as(org.headA.caller, DECIDE, [id, true, ANSWER, 28, 52]), /giống kết quả hiện hành/);
  await assert.rejects(db.as(org.headA.caller, DECIDE, [id, true, ANSWER, 31, 52]), /tiêu chí chung tối đa 30/);
  await assert.rejects(db.as(org.headA.caller, DECIDE, [id, false, "Giữ nguyên", null, null]), /dài ít nhất 50 ký tự/);
  await db.as(org.headA.caller, DECIDE, [id, false, ANSWER, null, null]);
  await assert.rejects(db.as(org.headA.caller, DECIDE, [id, true, ANSWER, 28, 60]), /đã được giải quyết/);
  const [rows] = await db.owner("SELECT count(*)::integer AS count FROM result_revisions WHERE official_id = $1", [org.staffA2.id]);
  assert.equal(rows!.count, 0);
});

test("a locked month changes only through an accepted appeal, and every version stays as written", async () => {
  await assert.rejects(
    db.owner(
      `INSERT INTO result_revisions (period_id, official_id, version, appeal_id, general_points, result_points, total, score_level, reason)
       SELECT $1, $2, 2, id, 30, 70, 100, 'excellent', 'Tự sửa' FROM appeals WHERE official_id = $2 LIMIT 1`,
      [october, org.staffA2.id],
    ),
    /chỉ được thay khi giải quyết kiến nghị/,
  );
  await assert.rejects(db.superuser("UPDATE kpi.result_revisions SET total = 100"), /chỉ cho phép thêm dòng/);
  await assert.rejects(db.superuser("DELETE FROM kpi.result_revisions"), /chỉ cho phép thêm dòng/);
  const second = await openAppeal(db, "u-staffA1", org.staffA1.id, { period: october });
  await db.as(org.headA.caller, DECIDE, [second, true, ANSWER, 30, 60]);
  const versions = await db.as(org.staffB1.caller, "SELECT version FROM result_revisions ORDER BY version");
  assert.deepEqual(versions, []);
  const own = await db.as(org.staffA1.caller, "SELECT version, total::float FROM result_revisions ORDER BY version");
  assert.deepEqual(own, [{ version: 2, total: 88 }, { version: 3, total: 90 }]);
  const [current] = await db.as(org.staffA1.caller, "SELECT total::float, score_level FROM current_results WHERE period_id = $1", [october]);
  assert.deepEqual(current, { total: 90, score_level: "excellent" });
});

test("an accepted appeal on a year is decided by the rater as a new decision linked to the appeal", async () => {
  await decideYear(db, org.staffB1.id, YEAR, "good", org.director.id);
  const id = await openAppeal(db, "u-staffB1", org.staffB1.id, { year: YEAR });
  await assert.rejects(
    db.as(org.headB.caller, "SELECT decide_appeal($1, true, $2, level => 'excellent', decision_number => '20/QĐ-SKHCN', decision_date => $3)", [
      id,
      ANSWER,
      `${YEAR}-12-20`,
    ]),
    /Chỉ Giám đốc giải quyết được/,
  );
  await assert.rejects(db.as(org.director.caller, "SELECT decide_appeal($1, true, $2)", [id, ANSWER]), /mức mới, số và ngày ký/);
  await assert.rejects(
    db.as(
      org.director.caller,
      `INSERT INTO annual_ratings (official_id, year, level, decision_number, decision_date, appeal_id)
       VALUES ($1, $2, 'excellent', '21/QĐ-SKHCN', make_date($2, 12, 20), $3)`,
      [org.staffB1.id, YEAR, id],
    ),
    /chỉ được ghi khi giải quyết kiến nghị/,
  );
  await assert.rejects(
    db.as(
      org.director.caller,
      "SELECT decide_appeal($1, true, $2, level => 'pass', decision_number => '20/QĐ-SKHCN', decision_date => $3)",
      [id, ANSWER, `${YEAR}-12-20`],
    ),
    /mức xếp loại phải là Hoàn thành tốt nhiệm vụ/,
  );
  await db.as(
    org.director.caller,
    "SELECT decide_appeal($1, true, $2, level => 'good', decision_number => '20/QĐ-SKHCN', decision_date => $3)",
    [id, ANSWER, `${YEAR}-12-20`],
  );
  const versions = await db.as(org.staffB1.caller, "SELECT version, level, decision_number, appeal_id, note, decided_by FROM annual_ratings ORDER BY version");
  assert.deepEqual(versions, [
    { version: 1, level: "good", decision_number: "15/QĐ-SKHCN", appeal_id: null, note: null, decided_by: org.director.id },
    { version: 2, level: "good", decision_number: "20/QĐ-SKHCN", appeal_id: id, note: ANSWER, decided_by: org.director.id },
  ]);
});
