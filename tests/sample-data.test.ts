// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { PEOPLE, PRODUCTS } from "../scripts/sample/data.ts";
import { bounds, buildSample, type Calendar, HAS_DATA, periodOf, renderSql, type Sample } from "../scripts/sample/generate.ts";
import { TestDatabase } from "./support/database.ts";

const ACCOUNTS = new Map(PEOPLE.map((person) => [person.username, `u-${person.username}`]));
const PERSONNEL = { sub: "u-dtttam", roles: ["kpi.cong-chuc", "kpi.to-chuc-can-bo"] };

async function calendarOf(db: TestDatabase): Promise<Calendar> {
  const rows = await db.owner("SELECT day::text AS day, kind FROM calendar_days");
  return new Map(rows.map((row) => [String(row.day), row.kind as "holiday" | "workday"]));
}

async function load(today: string): Promise<{ db: TestDatabase; sample: Sample; sql: string }> {
  const db = await TestDatabase.create();
  const sample = buildSample({ today, yearEndDay: 15, calendar: await calendarOf(db) });
  const sql = renderSql(sample, ACCOUNTS);
  try {
    await db.client.query(sql);
  } catch (error) {
    await db.client.query("ROLLBACK");
    await db.drop();
    throw error;
  }
  return { db, sample, sql };
}

async function statuses(db: TestDatabase): Promise<string[]> {
  const rows = await db.owner("SELECT year || '/' || number || ' ' || status AS period FROM periods ORDER BY due_from");
  return rows.map((row) => String(row.period));
}

async function periodId(db: TestDatabase, year: number, number: number): Promise<number> {
  const [row] = await db.owner("SELECT id FROM periods WHERE kind = 'month' AND year = $1 AND number = $2", [year, number]);
  return Number(row!.id);
}

test("period bounds of the generator match the database", async () => {
  const db = await TestDatabase.create();
  try {
    for (const number of [1, 2, 6, 11, 12]) {
      const [row] = await db.owner("SELECT due_from::text AS from, due_to::text AS to FROM period_bounds('month', 2026, $1, 15)", [number]);
      const period = bounds(2026, number, 15);
      assert.deepEqual([period.from, period.to], [row!.from, row!.to]);
    }
  } finally {
    await db.drop();
  }
});

test("the months of the sample follow the run date", () => {
  const calendar: Calendar = new Map();
  const shape = (today: string): unknown => {
    const sample = buildSample({ today, yearEndDay: 15, calendar });
    return {
      closed: sample.closed.map((period) => `${period.number}/${period.year}`),
      pending: `${sample.pending.number}/${sample.pending.year}`,
      current: `${sample.current.number}/${sample.current.year}`,
      approved: sample.approvedYears,
      draft: sample.draftYear,
    };
  };
  const months = (year: number, last: number): string[] => Array.from({ length: last }, (_, i) => `${i + 1}/${year}`);
  assert.deepEqual(shape("2026-12-10"), { closed: months(2026, 10), pending: "11/2026", current: "12/2026", approved: [2026], draft: 2027 });
  assert.deepEqual(shape("2026-12-20"), { closed: months(2026, 11), pending: "12/2026", current: "1/2027", approved: [2026, 2027], draft: 2028 });
  assert.deepEqual(shape("2027-01-12"), { closed: months(2026, 11), pending: "12/2026", current: "1/2027", approved: [2026, 2027], draft: 2028 });
  assert.deepEqual(shape("2027-02-10"), { closed: [], pending: "1/2027", current: "2/2027", approved: [2027], draft: 2028 });
  assert.deepEqual(periodOf("2026-12-15", 15), { year: 2026, number: 12 });
  assert.deepEqual(periodOf("2026-12-16", 15), { year: 2027, number: 1 });
});

test("the same run date always gives the same data", () => {
  const options = { today: "2026-12-10", yearEndDay: 15, calendar: new Map() as Calendar };
  assert.equal(renderSql(buildSample(options), ACCOUNTS), renderSql(buildSample(options), ACCOUNTS));
});

describe("sample data run on 10/12/2026", () => {
  let db: TestDatabase;
  let sample: Sample;
  let sql: string;

  before(async () => {
    ({ db, sample, sql } = await load("2026-12-10"));
  });

  after(async () => {
    await db.drop();
  });

  test("an agency with five departments, thirty officials and twenty products", async () => {
    const [counts] = await db.owner(
      `SELECT (SELECT count(*) FROM units WHERE parent_id IS NULL)::int AS agencies,
          (SELECT count(*) FROM units WHERE parent_id IS NOT NULL)::int AS departments,
          (SELECT count(*) FROM officials)::int AS officials,
          (SELECT count(DISTINCT peer_group) FROM job_positions)::int AS groups,
          (SELECT count(*) FROM supervision)::int AS supervised,
          (SELECT count(*) FROM catalog_products JOIN catalogs ON catalogs.id = catalog_id WHERE status = 'approved')::int AS approved,
          (SELECT count(*) FROM catalog_products JOIN catalogs ON catalogs.id = catalog_id WHERE status = 'draft')::int AS draft`,
    );
    assert.deepEqual(counts, { agencies: 1, departments: 5, officials: 30, groups: 3, supervised: 12, approved: 20, draft: 22 });
    assert.equal(PRODUCTS.length, 20);
  });

  test("coefficients follow the handbook, the draft catalog uses the example of chapter II", async () => {
    const rows = await db.owner(
      `SELECT catalogs.year, catalogs.status, coefficient::float FROM catalog_products JOIN catalogs ON catalogs.id = catalog_id
       WHERE task = 'Phát hành văn bản' ORDER BY catalogs.year`,
    );
    assert.deepEqual(rows, [
      { year: 2026, status: "approved", coefficient: 0.8 },
      { year: 2027, status: "draft", coefficient: 0.6 },
    ]);
  });

  test("months before last month are closed, last month and this month are open", async () => {
    assert.deepEqual(await statuses(db), [
      ...Array.from({ length: 10 }, (_, i) => `2026/${i + 1} closed`),
      "2026/11 open",
      "2026/12 open",
    ]);
  });

  test("scores in the database match the scores the generator aimed for", async () => {
    const rows = await db.owner(
      `SELECT periods.number, officials.user_id, period_results.total::float AS total
       FROM period_results JOIN periods ON periods.id = period_id JOIN officials ON officials.id = official_id
       WHERE period_results.total IS NOT NULL`,
    );
    assert.ok(rows.length > 250, `chỉ có ${rows.length} kết quả`);
    for (const row of rows) {
      const expected = sample.totals.get(`2026-${String(row.number).padStart(2, "0")}`)!.get(String(row.user_id).slice(2))!;
      assert.ok(Math.abs(Number(row.total) - expected) < 0.01, `${row.user_id} tháng ${row.number}: ${row.total} khác ${expected}`);
    }
  });

  test("the weak month of one official lowers d of the department head and the director", async () => {
    const rows = await db.owner(
      `SELECT officials.user_id, period_results.total::float AS total, period_results.d::float AS d
       FROM period_results JOIN periods ON periods.id = period_id JOIN officials ON officials.id = official_id
       WHERE periods.number = 10 AND officials.user_id IN ('u-ovtai', 'u-cmtri', 'u-lqthinh', 'u-vtmhanh')
       ORDER BY officials.user_id`,
    );
    const byUser = new Map(rows.map((row) => [row.user_id, row]));
    assert.ok(Number(byUser.get("u-ovtai")!.total) < 50);
    assert.equal(byUser.get("u-cmtri")!.d, 0.5);
    assert.equal(byUser.get("u-lqthinh")!.d, 0.5);
    assert.equal(byUser.get("u-vtmhanh")!.d, 1);
  });

  test("absences, the new official and the excellent officials", async () => {
    const absent = await db.owner(
      `SELECT officials.user_id, string_agg(periods.number::text, ',' ORDER BY periods.number) AS months
       FROM period_results JOIN periods ON periods.id = period_id JOIN officials ON officials.id = official_id
       WHERE period_results.absent GROUP BY officials.user_id ORDER BY officials.user_id`,
    );
    assert.deepEqual(absent, [
      { user_id: "u-lthnhung", months: "1,2,3" },
      { user_id: "u-lvsang", months: "8" },
      { user_id: "u-tvloc", months: "6" },
    ]);
    const [newcomer] = await db.owner(
      "SELECT min(periods.number)::int AS first FROM period_results JOIN periods ON periods.id = period_id JOIN officials ON officials.id = official_id WHERE user_id = 'u-dgbao'",
    );
    assert.equal(newcomer!.first, 8);
    const [lowest] = await db.owner(
      `SELECT min(total)::float AS total FROM period_results JOIN officials ON officials.id = official_id
       WHERE user_id IN ('u-bmquan', 'u-tqhuy', 'u-katuan', 'u-tndlinh', 'u-hdkhoa')`,
    );
    assert.ok(Number(lowest!.total) >= 93);
  });

  test("annual proposals show every level, the 20 percent cap and the limit of the organization", async () => {
    const rows = await db.as(PERSONNEL, "SELECT official_id, eligible, proposed_level, capped, limited_by_org FROM annual_proposals(2026)");
    const users = new Map((await db.owner("SELECT id, user_id FROM officials")).map((row) => [Number(row.id), String(row.user_id).slice(2)]));
    const proposal = (username: string): Record<string, unknown> => rows.find((row) => users.get(Number(row.official_id)) === username)!;
    const levels = new Set(rows.map((row) => row.proposed_level));
    assert.deepEqual([...levels].filter((level) => level !== null).sort(), ["excellent", "fail", "good", "pass"]);
    assert.ok(levels.has(null));
    assert.equal(rows.filter((row) => row.capped).length, 3);
    assert.equal(proposal("pqvinh").limited_by_org, true);
    assert.equal(proposal("pqvinh").proposed_level, "good");
    assert.equal(proposal("dtlong").proposed_level, "excellent");
    assert.equal(proposal("dgbao").eligible, false);
    assert.equal(proposal("tbnam").proposed_level, "fail");
    assert.equal(proposal("ovtai").proposed_level, "pass");
  });

  test("tasks moved to a colleague, appeals and work of this month in every state", async () => {
    const [moved] = await db.owner(
      `SELECT string_agg(periods.number::text, ',' ORDER BY periods.number) AS months
       FROM assignments JOIN periods ON periods.id = period_id WHERE transferred_from IS NOT NULL`,
    );
    assert.equal(moved!.months, "9,12");
    const appeals = await db.owner("SELECT status, due_on < DATE '2026-12-10' AS late FROM appeals ORDER BY id");
    assert.deepEqual(appeals, [
      { status: "rejected", late: true },
      { status: "open", late: false },
      { status: "open", late: true },
    ]);
    const [states] = await db.owner(
      `SELECT count(*) FILTER (WHERE approved_at IS NOT NULL)::int AS approved,
          count(*) FILTER (WHERE approved_at IS NULL AND completed_on IS NOT NULL)::int AS waiting,
          count(*) FILTER (WHERE completed_on IS NULL AND rework_count > 0)::int AS rework,
          count(*) FILTER (WHERE completed_on IS NULL AND rework_count = 0 AND NOT transferred AND due_on < DATE '2026-12-10')::int AS overdue,
          count(*) FILTER (WHERE completed_on IS NULL AND due_on >= DATE '2026-12-10')::int AS open,
          count(*) FILTER (WHERE due_on = DATE '2026-12-11')::int AS tomorrow,
          count(*) FILTER (WHERE assignments.kind = 'extra')::int AS extra,
          count(*) FILTER (WHERE assignments.kind = 'adhoc')::int AS adhoc
       FROM assignments JOIN periods ON periods.id = period_id WHERE periods.number = 12`,
    );
    for (const [state, count] of Object.entries(states!)) {
      assert.ok(Number(count) > 0, `tháng này không có việc ở trạng thái ${state}`);
    }
    const [forms] = await db.owner("SELECT count(*)::int AS forms FROM monthly_forms JOIN periods ON periods.id = period_id WHERE number = 12");
    assert.equal(forms!.forms, 0);
    const [mix] = await db.owner(
      `SELECT count(*) FILTER (WHERE basis = 'hours')::int AS hours, count(*) FILTER (WHERE basis = 'outside')::int AS outside,
          count(*) FILTER (WHERE share < 1)::int AS shared, count(*) FILTER (WHERE delay_excuse IS NOT NULL)::int AS delay,
          count(*) FILTER (WHERE quality_excuse IS NOT NULL)::int AS quality, count(*) FILTER (WHERE rework_count > 0)::int AS rework
       FROM assignments`,
    );
    for (const [kind, count] of Object.entries(mix!)) {
      assert.ok(Number(count) > 0, `không có việc loại ${kind}`);
    }
  });

  test("the command stops when the app already has data", async () => {
    const [row] = await db.superuser(`SELECT ${HAS_DATA} AS has_data`);
    assert.equal(row!.has_data, true);
    await assert.rejects(db.client.query(sql), /đã có dữ liệu của ứng dụng kpi/);
    await db.client.query("ROLLBACK");
  });

  test("personnel staff can close last month and cannot close this month yet", async () => {
    const [closed] = await db.as(PERSONNEL, "SELECT close_period($1) AS count", [await periodId(db, 2026, 11)]);
    assert.equal(closed!.count, 30);
    await assert.rejects(db.as(PERSONNEL, "SELECT close_period($1)", [await periodId(db, 2026, 12)]), /chưa đủ dữ liệu/);
  });
});

test("an empty app has no data for the check of the command", async () => {
  const db = await TestDatabase.create();
  try {
    const [row] = await db.superuser(`SELECT ${HAS_DATA} AS has_data`);
    assert.equal(row!.has_data, false);
  } finally {
    await db.drop();
  }
});

test("sample data run in January spans two years and can close December", async () => {
  const { db } = await load("2027-01-12");
  try {
    assert.deepEqual((await statuses(db)).slice(-3), ["2026/11 closed", "2026/12 open", "2027/1 open"]);
    const [closed] = await db.as(PERSONNEL, "SELECT close_period($1) AS count", [await periodId(db, 2026, 12)]);
    assert.equal(closed!.count, 30);
  } finally {
    await db.drop();
  }
});

test("sample data run in February has no closed month and no appeal", async () => {
  const { db, sample } = await load("2027-02-10");
  try {
    assert.deepEqual(await statuses(db), ["2027/1 open", "2027/2 open"]);
    assert.equal(sample.appeals.length, 0);
    const [closed] = await db.as(PERSONNEL, "SELECT close_period($1) AS count", [await periodId(db, 2027, 1)]);
    assert.equal(closed!.count, 30);
  } finally {
    await db.drop();
  }
});
