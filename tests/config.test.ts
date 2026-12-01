// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { TestDatabase } from "./support/database.ts";

let db: TestDatabase;

before(async () => {
  db = await TestDatabase.create();
});

after(async () => {
  await db.drop();
});

test("the default configuration follows Decree 335", async () => {
  const [row] = await db.as(
    { sub: "u-1", roles: ["kpi.cong-chuc"] },
    `SELECT general_max::float, result_max::float, deduction_rate::float, excellent_from::float, good_from::float,
        pass_from::float, excellent_cap::float, excellent_cap_outstanding::float, leader_reduced::float,
        min_months, year_end_day, appeal_days
     FROM current_config()`,
  );
  assert.deepEqual(row, {
    general_max: 30,
    result_max: 70,
    deduction_rate: 0.25,
    excellent_from: 90,
    good_from: 70,
    pass_from: 50,
    excellent_cap: 0.2,
    excellent_cap_outstanding: 0.25,
    leader_reduced: 0.5,
    min_months: 6,
    year_end_day: 15,
    appeal_days: 7,
  });
});

test("the general criteria of Form 01 add up to the general maximum", async () => {
  const [row] = await db.owner(
    "SELECT count(*)::int AS n, sum(max_points)::float AS total, (SELECT general_max::float FROM current_config()) AS expected FROM general_criteria",
  );
  assert.deepEqual(row, { n: 10, total: 30, expected: 30 });
  const sections = await db.owner("SELECT section, sum(max_points)::float AS total FROM general_criteria GROUP BY section ORDER BY section");
  assert.deepEqual(sections, [
    { section: "I", total: 10 },
    { section: "II", total: 10 },
    { section: "III", total: 10 },
  ]);
});

test("reasons that need an explanation are at least 50 characters long from the second version", async () => {
  const rows = await db.owner("SELECT min_reason_length FROM config_versions ORDER BY id LIMIT 2");
  assert.deepEqual(rows, [{ min_reason_length: 20 }, { min_reason_length: 50 }]);
  const [same] = await db.owner(
    `SELECT (to_jsonb(first) - 'id' - 'created_at' - 'note' - 'min_reason_length') = (to_jsonb(second) - 'id' - 'created_at' - 'note' - 'min_reason_length') AS same
     FROM config_versions AS first, config_versions AS second WHERE first.id = 1 AND second.id = 2`,
  );
  assert.equal(same!.same, true);
});

test("configuration changes add a version and never rewrite one", async () => {
  const [before] = await db.owner("SELECT count(*)::int AS n FROM config_versions");
  await db.owner("INSERT INTO config_versions (note, excellent_cap_outstanding) VALUES ('Cơ quan có thành tích nổi trội', 0.25)");
  const [row] = await db.owner("SELECT count(*)::int AS n, (SELECT note FROM current_config()) AS note FROM config_versions");
  assert.deepEqual(row, { n: Number(before!.n) + 1, note: "Cơ quan có thành tích nổi trội" });
  await assert.rejects(db.owner("UPDATE config_versions SET pass_from = 40"), /chỉ cho phép thêm dòng/);
  await assert.rejects(db.superuser("DELETE FROM config_versions"), /chỉ cho phép thêm dòng/);
  await assert.rejects(db.owner("INSERT INTO config_versions (note, general_max) VALUES ('Sai tổng', 40)"), /check/);
});

async function after7(start: string): Promise<string> {
  const [row] = await db.owner("SELECT add_working_days($1, 7)::text AS day", [start]);
  return String(row!.day);
}

test("working days skip weekends and holidays and count make-up Saturdays", async () => {
  assert.equal(await after7("2026-11-20"), "2026-12-02");
  assert.equal(await after7("2026-12-01"), "2026-12-10");
  const [row] = await db.owner(
    `SELECT add_working_days('2026-02-13', 1)::text AS tet, add_working_days('2026-01-09', 1)::text AS makeup,
        add_working_days('2026-08-28', 1)::text AS national, is_working_day('2026-08-22') AS saturday`,
  );
  assert.deepEqual(row, { tet: "2026-02-23", makeup: "2026-01-10", national: "2026-09-03", saturday: true });
});

test("a holiday must fall on a weekday and a make-up day on a weekend", async () => {
  await assert.rejects(
    db.owner("INSERT INTO calendar_days (day, kind, name, source) VALUES ('2026-04-26', 'holiday', 'Giỗ Tổ', 'Thử')"),
    /calendar_days_check/,
  );
  await assert.rejects(
    db.owner("INSERT INTO calendar_days (day, kind, name, source) VALUES ('2026-04-28', 'workday', 'Làm bù', 'Thử')"),
    /calendar_days_check/,
  );
});
