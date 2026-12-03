// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { after, before, describe, test } from "node:test";
import { PEOPLE, PRODUCTS, SUPERIOR } from "../scripts/sample/data.ts";
import {
  bounds,
  buildSample,
  type Calendar,
  CLOSED_PERIODS,
  closingLines,
  currentForms,
  DECIDED_FORMS,
  HAS_DATA,
  OPEN_APPEALS,
  periodOf,
  renderRevisions,
  renderSql,
  type Sample,
  startsOf,
  uploadsOf,
} from "../scripts/sample/generate.ts";
import { TestDatabase } from "./support/database.ts";

const ACCOUNTS = new Map([...PEOPLE, SUPERIOR].map((person) => [person.username, `u-${person.username}`]));
const PERSONNEL = { sub: "u-dtttam", roles: ["kpi.cong-chuc", "kpi.to-chuc-can-bo"] };
const CHAIR = { sub: "u-hmdat", roles: ["kpi.cap-tren"] };
const WAITING = "Phiếu của Lê Quang Thịnh đang chờ Hoàng Minh Đạt xác nhận";

async function calendarOf(db: TestDatabase): Promise<Calendar> {
  const rows = await db.owner("SELECT day::text AS day, kind FROM calendar_days");
  return new Map(rows.map((row) => [String(row.day), row.kind as "holiday" | "workday"]));
}

async function load(today: string): Promise<{ db: TestDatabase; sample: Sample; sql: string }> {
  const db = await TestDatabase.create();
  const sample = buildSample({ today, yearEndDay: 15, calendar: await calendarOf(db) });
  const files = new Map(uploadsOf(sample).map((upload, index) => [upload.key, `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`]));
  const sql = renderSql(sample, ACCOUNTS, files);
  try {
    await db.client.query(sql);
    const revisions = renderRevisions(sample, ACCOUNTS);
    if (revisions) {
      await db.client.query(revisions);
    }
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

async function leftToClose(db: TestDatabase, year: number, number: number): Promise<string[]> {
  const rows = await db.as(PERSONNEL, "SELECT message FROM close_blockers($1) WHERE kind <> 'running'", [await periodId(db, year, number)]);
  return rows.map((row) => String(row.message));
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

  test("an agency with five departments, thirty officials and twenty products, under a managing body with only its head", async () => {
    const [counts] = await db.owner(
      `SELECT (SELECT count(*) FROM units WHERE parent_id IS NULL AND managed_by IS NOT NULL)::int AS agencies,
          (SELECT count(*) FROM units WHERE parent_id IS NOT NULL)::int AS departments,
          (SELECT count(*) FROM officials WHERE job_position_id IS NOT NULL)::int AS officials,
          (SELECT string_agg(units.name || ': ' || officials.full_name || ', ' || officials.title, '; ') FROM officials
           JOIN units ON units.id = officials.unit_id WHERE units.id IN (SELECT managed_by FROM units))::text AS managing,
          (SELECT count(DISTINCT peer_group) FROM job_positions)::int AS groups,
          (SELECT count(*) FROM supervision)::int AS supervised,
          (SELECT count(*) FROM catalog_products JOIN catalogs ON catalogs.id = catalog_id WHERE status = 'approved')::int AS approved,
          (SELECT count(*) FROM catalog_products JOIN catalogs ON catalogs.id = catalog_id WHERE status = 'submitted')::int AS submitted,
          (SELECT place FROM units WHERE parent_id IS NULL AND managed_by IS NOT NULL) AS place`,
    );
    assert.deepEqual(counts, {
      agencies: 1,
      departments: 5,
      officials: 30,
      managing: "Ủy ban nhân dân tỉnh X: Hoàng Minh Đạt, Chủ tịch",
      groups: 3,
      supervised: 12,
      approved: 20,
      submitted: 22,
      place: "X",
    });
    assert.equal(PRODUCTS.length, 20);
  });

  test("coefficients follow the handbook, the draft catalog uses the example of chapter II", async () => {
    const rows = await db.owner(
      `SELECT catalogs.year, catalogs.status, coefficient::float FROM catalog_products JOIN catalogs ON catalogs.id = catalog_id
       WHERE task = 'Phát hành văn bản' ORDER BY catalogs.year`,
    );
    assert.deepEqual(rows, [
      { year: 2026, status: "approved", coefficient: 0.8 },
      { year: 2027, status: "submitted", coefficient: 0.6 },
    ]);
  });

  test("personnel submit each catalog, the head of the managing body approved this year and returned next year once", async () => {
    const rows = await db.owner(
      `SELECT catalogs.year, catalogs.status, catalogs.approved_by, submitter.user_id AS submitted_by,
          string_agg(catalog_reviews.action || ' ' || actor.user_id || ' ' || to_char(catalog_reviews.acted_at, 'YYYY-MM-DD'), ', '
              ORDER BY catalog_reviews.acted_at) AS reviews,
          bool_and(catalog_reviews.action <> 'return' OR length(catalog_reviews.reason) >= 50) AS reasons
       FROM catalogs JOIN officials AS submitter ON submitter.id = catalogs.submitted_by
       JOIN catalog_reviews ON catalog_reviews.catalog_id = catalogs.id JOIN officials AS actor ON actor.id = catalog_reviews.acted_by
       GROUP BY catalogs.id, submitter.user_id ORDER BY catalogs.year`,
    );
    assert.deepEqual(rows, [
      {
        year: 2026,
        status: "approved",
        approved_by: "u-hmdat",
        submitted_by: "u-dtttam",
        reviews: "submit u-dtttam 2025-12-01, approve u-hmdat 2025-12-04",
        reasons: true,
      },
      {
        year: 2027,
        status: "submitted",
        approved_by: null,
        submitted_by: "u-dtttam",
        reviews: "submit u-dtttam 2026-12-02, return u-hmdat 2026-12-04, submit u-dtttam 2026-12-09",
        reasons: true,
      },
    ]);
    const [approved] = await db.owner("SELECT min(approved_at) < min(periods.due_from) AS before FROM catalogs, periods WHERE catalogs.status = 'approved'");
    assert.equal(approved!.before, true);
  });

  test("months before last month are closed, last month and this month are open", async () => {
    assert.deepEqual(await statuses(db), [
      ...Array.from({ length: 10 }, (_, i) => `2026/${i + 1} closed`),
      "2026/11 open",
      "2026/12 open",
    ]);
  });

  test("every form of a past month is sent and confirmed after the month except the form of the director last month", async () => {
    const [counts] = await db.owner(
      `SELECT count(*)::int AS forms,
          count(*) FILTER (WHERE submitted_at IS NULL OR submitted_at::date < periods.due_to)::int AS early_sent,
          count(*) FILTER (WHERE confirmed_at::date <= periods.due_to OR confirmed_at < submitted_at)::int AS early_confirmed,
          string_agg(officials.user_id || ' ' || periods.number, ', ') FILTER (WHERE confirmed_at IS NULL) AS unconfirmed
       FROM monthly_forms JOIN periods ON periods.id = period_id JOIN officials ON officials.id = official_id
       WHERE periods.due_to < DATE '2026-12-10'`,
    );
    assert.deepEqual(counts, { forms: counts!.forms, early_sent: 0, early_confirmed: 0, unconfirmed: "u-lqthinh 11" });
    const [waiting] = await db.owner(
      `SELECT count(*)::int AS scored, count(confirmed_score)::int AS confirmed FROM general_scores
       JOIN monthly_forms USING (period_id, official_id) WHERE monthly_forms.submitted_at IS NOT NULL AND monthly_forms.confirmed_at IS NULL`,
    );
    assert.deepEqual(waiting, { scored: 10, confirmed: 0 });
    assert.ok(Number(counts!.forms) > 300);
    const [order] = await db.owner(
      `SELECT count(*)::int AS wrong
       FROM monthly_forms AS leader
       CROSS JOIN LATERAL unnest(scope_members(leader.official_id, leader.period_id)) AS member
       JOIN monthly_forms AS below ON below.period_id = leader.period_id AND below.official_id = member
       WHERE below.confirmed_at > leader.confirmed_at`,
    );
    assert.equal(order!.wrong, 0);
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

  test("about a fifth of the tasks of each closed month are late, rework and partial work stay below half", async () => {
    const months = await db.as(
      PERSONNEL,
      `SELECT periods.number, summary.tasks, summary.late_tasks, summary.late_rate::float AS rate
       FROM periods CROSS JOIN LATERAL dashboard_summary(periods.id) AS summary
       WHERE periods.status = 'closed' ORDER BY periods.number`,
    );
    assert.equal(months.length, 10);
    for (const month of months) {
      assert.ok(Number(month.rate) >= 0.12 && Number(month.rate) <= 0.3, `tháng ${month.number} có ${month.late_tasks}/${month.tasks} công việc trễ hạn`);
    }
    const late = months.reduce((sum, month) => sum + Number(month.late_tasks), 0) / months.reduce((sum, month) => sum + Number(month.tasks), 0);
    assert.ok(late >= 0.15 && late <= 0.25, `tỷ lệ trễ hạn chung là ${late}`);
    const [shares] = await db.owner(
      `SELECT avg((rework_count > 0)::int)::float AS rework, avg((completed_quantity < quantity)::int)::float AS partial
       FROM assignments JOIN periods ON periods.id = period_id WHERE periods.status = 'closed' AND NOT transferred`,
    );
    assert.ok(Number(shares!.rework) < 0.5, `tỷ lệ làm lại là ${shares!.rework}`);
    assert.ok(Number(shares!.partial) < 0.5, `tỷ lệ hoàn thành một phần là ${shares!.partial}`);
  });

  test("the dashboard of a closed month shows the same numbers as direct queries on the stored results and tasks", async () => {
    const october = await periodId(db, 2026, 10);
    const [summary] = await db.as(
      PERSONNEL,
      "SELECT officials, scored, average::float, tasks, late_tasks, below_pass, excellent, good, pass, fail FROM dashboard_summary($1)",
      [october],
    );
    const [results] = await db.owner(
      `SELECT count(*)::int AS officials, count(total)::int AS scored, avg(total)::float AS average,
          count(*) FILTER (WHERE total < 50)::int AS below_pass,
          count(*) FILTER (WHERE score_level = 'excellent')::int AS excellent, count(*) FILTER (WHERE score_level = 'good')::int AS good,
          count(*) FILTER (WHERE score_level = 'pass')::int AS pass, count(*) FILTER (WHERE score_level = 'fail')::int AS fail
       FROM period_results WHERE period_id = $1`,
      [october],
    );
    const [work] = await db.owner(
      `SELECT count(*)::int AS tasks, count(*) FILTER (WHERE completed_on > due_on)::int AS late_tasks
       FROM assignments WHERE period_id = $1 AND stage NOT IN ('draft', 'transferred')`,
      [october],
    );
    assert.deepEqual(summary, { ...results, ...work });
    assert.ok(Number(results!.below_pass) > 0 && Number(results!.excellent) > 0);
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

  test("annual rating is decided in two units, proposed in one with an excellent case over the cap, and only self rated elsewhere", async () => {
    const rows = await db.owner(
      `SELECT substr(officials.user_id, 3) AS official, units.code AS unit, forms.self_level AS self, dossiers.minutes_file IS NOT NULL AS minutes,
          dossiers.proposed_level AS proposed, ratings.level AS decided, ratings.decision_number AS number, ratings.decision_date::text AS day,
          ratings.handling IS NOT NULL AS handling, rater.user_id AS rater
       FROM officials JOIN units ON units.id = officials.unit_id
       LEFT JOIN annual_forms AS forms ON forms.official_id = officials.id AND forms.year = 2026
       LEFT JOIN annual_dossiers AS dossiers ON dossiers.official_id = officials.id AND dossiers.year = 2026
       LEFT JOIN annual_ratings AS ratings ON ratings.official_id = officials.id AND ratings.year = 2026
       LEFT JOIN officials AS rater ON rater.id = ratings.decided_by
       WHERE officials.job_position_id IS NOT NULL`,
    );
    const of = (username: string): Record<string, unknown> => rows.find((row) => row.official === username)!;
    const decided = rows.filter((row) => row.decided !== null);
    assert.deepEqual([...new Set(decided.map((row) => row.unit))].sort(), ["SKHCN-KHTC", "SKHCN-VP"]);
    assert.equal(decided.length, 10);
    assert.ok(decided.every((row) => row.number === "125/QĐ-SKHCN" && row.day === "2026-12-09" && row.handling && row.rater === "u-lqthinh"));
    assert.equal(rows.filter((row) => row.minutes).length, 15);
    assert.deepEqual(
      rows.filter((row) => row.proposed !== null && row.decided === null).map((row) => row.unit).filter((unit, index, all) => all.indexOf(unit) === index),
      ["SKHCN-QLKH"],
    );
    assert.equal(rows.filter((row) => row.self !== null).length, 26);
    assert.deepEqual(
      ["ltpthao", "pttxuan", "lthnhung", "dgbao"].map((username) => of(username).self),
      [null, null, null, null],
    );
    assert.deepEqual([of("bmquan").decided, of("tqhuy").decided, of("pqvinh").decided], ["excellent", "excellent", "good"]);
    assert.deepEqual([of("katuan").proposed, of("tndlinh").proposed, of("dtlong").proposed, of("lvsang").proposed], ["excellent", "good", "excellent", "pass"]);
    assert.equal(of("tbnam").self, "good");
    const [katuan] = await db.owner("SELECT id FROM officials WHERE user_id = 'u-katuan'");
    await assert.rejects(
      db.flow(
        `INSERT INTO annual_ratings (official_id, year, level, decision_number, decision_date, decided_by)
         SELECT $1, 2026, 'excellent', '126/QĐ-SKHCN', DATE '2026-12-10', id FROM officials WHERE user_id = 'u-lqthinh'`,
        [katuan!.id],
      ),
      /đã có 2 người hoàn thành xuất sắc nhiệm vụ, tối đa là 2 người/,
    );
    const published = await db.as({ sub: "u-ltpthao", roles: ["kpi.cong-chuc"] }, "SELECT full_name FROM published_ratings(2026)");
    assert.equal(published.length, 10);
    const [notices] = await db.superuser("SELECT count(*)::int AS n FROM core.notifications WHERE dedup_key LIKE 'annual:2026:%' AND app = 'kpi'");
    assert.equal(notices!.n, 10);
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
      { status: "accepted", late: true },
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

  test("an accepted appeal of the demo official adds version 2 of an older month and keeps version 1", async () => {
    const [row] = await db.owner(
      `SELECT periods.number, revisions.version, (revisions.result_points - results.result_points)::float AS raise,
          revisions.general_points = results.general_points AS same_general, resolver.user_id AS resolver,
          revisions.reason = appeals.response AS reason, appeals.responded_by = revisions.decided_by AS same_person,
          revisions.decided_at > appeals.received_on AS later,
          (SELECT version FROM current_results AS c WHERE c.period_id = results.period_id AND c.official_id = results.official_id) AS current
       FROM result_revisions AS revisions
       JOIN period_results AS results USING (period_id, official_id)
       JOIN appeals ON appeals.id = revisions.appeal_id
       JOIN periods ON periods.id = revisions.period_id
       JOIN officials ON officials.id = revisions.official_id
       JOIN officials AS resolver ON resolver.id = revisions.decided_by
       WHERE officials.user_id = 'u-ltpthao'`,
    );
    assert.deepEqual(row, {
      number: 8,
      version: 2,
      raise: 4.5,
      same_general: true,
      resolver: "u-cmtri",
      reason: true,
      same_person: true,
      later: true,
      current: 2,
    });
  });

  test("forms of the closed months, of the new result after the appeal and of each annual decision have a printer", async () => {
    const closed = await db.superuser(CLOSED_PERIODS);
    assert.deepEqual(
      closed.map((row) => Number(row.id)),
      await Promise.all([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((number) => periodId(db, 2026, number))),
    );
    const rows = await db.superuser(DECIDED_FORMS);
    const [thao] = await db.owner("SELECT id FROM officials WHERE user_id = 'u-ltpthao'");
    assert.deepEqual(
      rows.filter((row) => row.period_id !== null),
      [{ period_id: await periodId(db, 2026, 8), official_id: thao!.id, year: null, user_id: "u-cmtri" }],
    );
    const annual = rows.filter((row) => row.period_id === null);
    assert.equal(annual.length, 10);
    assert.ok(annual.every((row) => row.year === 2026 && row.user_id === "u-lqthinh"));
  });

  test("open appeals wait on the deadline timer, the late one fires at once", async () => {
    const rows = await db.superuser(OPEN_APPEALS);
    assert.equal(rows.length, 2);
    const [inTime, late] = rows.map((item) => String(item.overdue_at));
    assert.ok(inTime! > "2026-12-10T01:00:00Z", inTime);
    assert.ok(late! < "2026-12-10T01:00:00Z", late);
  });

  test("forms of this month are not made yet, half written or complete and wait for the last day of the month", async () => {
    const rows = await db.owner(
      `SELECT officials.user_id, monthly_forms.official_id IS NOT NULL AS made, monthly_forms.submitted_at IS NOT NULL AS sent,
          monthly_forms.weaknesses IS NOT NULL AS weaknesses, count(general_scores.criterion)::int AS scored,
          count(general_scores.confirmed_score)::int AS confirmed
       FROM officials
       JOIN periods ON periods.kind = 'month' AND periods.year = 2026 AND periods.number = 12
       LEFT JOIN monthly_forms ON monthly_forms.period_id = periods.id AND monthly_forms.official_id = officials.id
       LEFT JOIN general_scores ON general_scores.period_id = periods.id AND general_scores.official_id = officials.id
       WHERE needs_form(officials.id, periods.id)
       GROUP BY officials.user_id, monthly_forms.official_id, monthly_forms.submitted_at, monthly_forms.weaknesses`,
    );
    const state = (row: Record<string, unknown>): string => (!row.made ? "none" : row.weaknesses && row.scored === 10 ? "complete" : "partial");
    const counts = { none: 0, partial: 0, complete: 0 } as Record<string, number>;
    for (const row of rows) {
      counts[state(row)]! += 1;
      assert.deepEqual([row.sent, row.confirmed], [false, 0], String(row.user_id));
    }
    assert.equal(rows.length, PEOPLE.length);
    for (const [name, count] of Object.entries(counts)) {
      assert.ok(count >= 5, `chỉ có ${count} phiếu ở trạng thái ${name}`);
    }
    assert.equal(state(rows.find((row) => row.user_id === "u-ltpthao")!), "none");
    assert.deepEqual(currentForms(sample), counts);
  });

  test("every task has a reviewer and a history that matches its stage and its result", async () => {
    const rows = await db.owner(
      `SELECT assignments.id, stage, rework_count AS rework, reviewer_id IS NOT NULL AND opened_at IS NOT NULL AS opened,
          count(*) FILTER (WHERE work_actions.kind = 'report')::int AS reports,
          count(*) FILTER (WHERE work_actions.kind = 'review' AND outcome = 'rework')::int AS reworks,
          count(*) FILTER (WHERE work_actions.kind = 'review' AND outcome = 'approve')::int AS approvals,
          count(*) FILTER (WHERE work_actions.kind = 'unable')::int AS unable,
          count(*) FILTER (WHERE work_actions.kind = 'handle' AND new_official_id IS NOT NULL)::int AS moved,
          coalesce(max(committed_at) FILTER (WHERE work_actions.kind = 'report')::date = completed_on, completed_on IS NULL) AS done_on_last_report,
          coalesce(max(committed_at) FILTER (WHERE outcome = 'approve') = approved_at, approved_at IS NULL) AS approved_on_review,
          coalesce(bool_and(committed_at >= assigned_at), true) AS after_assignment
       FROM assignments LEFT JOIN work_actions ON work_actions.assignment_id = assignments.id
       GROUP BY assignments.id ORDER BY assignments.id`,
    );
    const expected = (row: Record<string, unknown>) => {
      const rework = Number(row.rework);
      switch (row.stage) {
        case "approved":
          return { reports: rework + 1, reworks: rework, approvals: 1, unable: 0, moved: 0 };
        case "submitted":
          return { reports: rework + 1, reworks: rework, approvals: 0, unable: 0, moved: 0 };
        case "open":
          return { reports: rework, reworks: rework, approvals: 0, unable: 0, moved: 0 };
        case "unable":
          return { reports: 0, reworks: 0, approvals: 0, unable: 1, moved: 0 };
        default:
          return { reports: 0, reworks: 0, approvals: 0, unable: 1, moved: 1 };
      }
    };
    for (const row of rows) {
      const { reports, reworks, approvals, unable, moved } = row;
      assert.deepEqual({ reports, reworks, approvals, unable, moved }, expected(row), `công việc số ${row.id} ở bước ${row.stage}`);
      assert.deepEqual([row.opened, row.done_on_last_report, row.approved_on_review, row.after_assignment], [true, true, true, true], `công việc số ${row.id}`);
    }
    const stages = new Set(rows.map((row) => row.stage));
    assert.deepEqual([...stages].sort(), ["approved", "open", "submitted", "transferred", "unable"]);
  });

  test("reports of last month and this month carry a file shared with the reviewer, older months do not", async () => {
    const rows = await db.owner(
      `SELECT periods.number, bool_and(cardinality(files) = 1) AS one_file, bool_and(cardinality(files) = 0) AS no_file
       FROM work_actions JOIN assignments ON assignments.id = work_actions.assignment_id JOIN periods ON periods.id = assignments.period_id
       WHERE work_actions.kind = 'report' GROUP BY periods.number ORDER BY periods.number`,
    );
    assert.deepEqual(
      rows.map((row) => [row.number, row.one_file ? "file" : row.no_file ? "none" : "mixed"]),
      [...Array.from({ length: 10 }, (_, i) => [i + 1, "none"]), [11, "file"], [12, "file"]],
    );
    const uploads = uploadsOf(sample);
    const reports = uploads.filter((upload) => !upload.key.startsWith("minutes:"));
    assert.ok(reports.length > 150, `chỉ có ${reports.length} file`);
    assert.equal(new Set(uploads.map((upload) => upload.name)).size, uploads.length);
    for (const upload of reports) {
      assert.match(upload.name, /^[a-z0-9-]+-cong-viec-\d+(-lan-\d)?\.pdf$/);
      assert.notEqual(upload.owner, upload.reviewer);
      assert.ok(["bao-cao", "cong-van", "bien-ban"].includes(upload.template), upload.template);
    }
    assert.deepEqual(
      uploads.filter((upload) => upload.key.startsWith("minutes:")).map((upload) => [upload.owner, upload.reviewer, upload.template]),
      [
        ["dtttam", "lqthinh", "bien-ban-xep-loai-van-phong"],
        ["dtttam", "lqthinh", "bien-ban-xep-loai-ke-hoach-tai-chinh"],
        ["dtttam", "lqthinh", "bien-ban-xep-loai-quan-ly-khoa-hoc"],
      ],
    );
    for (const upload of uploads) {
      assert.ok(existsSync(new URL(`../scripts/sample/files/${upload.template}.pdf`, import.meta.url)), upload.template);
    }
  });

  test("requests are waiting, accepted as an ad hoc task or rejected with a reason", async () => {
    const rows = await db.owner(
      `SELECT work_requests.status, assignments.kind AS task, work_requests.reviewer_id = evaluator_of(work_requests.official_id) AS reviewer,
          work_requests.created_at < DATE '2026-12-10' AS written_before, count(work_actions.id)::int AS decisions,
          max(length(work_actions.reason)) >= 50 AS long_reason
       FROM work_requests LEFT JOIN assignments ON assignments.id = work_requests.assignment_id
       LEFT JOIN work_actions ON work_actions.request_id = work_requests.id
       GROUP BY work_requests.id, assignments.kind ORDER BY work_requests.id`,
    );
    assert.deepEqual(rows, [
      { status: "pending", task: null, reviewer: true, written_before: true, decisions: 0, long_reason: null },
      { status: "pending", task: null, reviewer: true, written_before: true, decisions: 0, long_reason: null },
      { status: "rejected", task: null, reviewer: true, written_before: true, decisions: 1, long_reason: true },
      { status: "accepted", task: "adhoc", reviewer: true, written_before: true, decisions: 1, long_reason: null },
    ]);
  });

  test("work logs of this month fall on working days of each task, at most eight hours a day", async () => {
    const [row] = await db.owner(
      `WITH days AS (
         SELECT official_id, logged_on, sum(hours) AS hours FROM work_logs GROUP BY official_id, logged_on
       )
       SELECT (SELECT count(*) FROM work_logs)::int AS logs,
           (SELECT count(DISTINCT official_id) FROM work_logs)::int AS people,
           (SELECT max(hours) FROM days)::float AS busiest,
           (SELECT bool_and(is_working_day(logged_on) AND logged_on BETWEEN assigned_at::date AND DATE '2026-12-09'
               AND logged_on <= coalesce(completed_on, logged_on) AND periods.number = 12)
            FROM work_logs JOIN assignments ON assignments.id = work_logs.assignment_id JOIN periods ON periods.id = work_logs.period_id) AS inside`,
    );
    assert.ok(Number(row!.logs) > 60, `chỉ có ${row!.logs} dòng nhật ký`);
    assert.ok(Number(row!.people) > 20, `chỉ ${row!.people} người có nhật ký`);
    assert.ok(Number(row!.busiest) <= 8);
    assert.equal(row!.inside, true);
  });

  test("unfinished work of last month and this month starts at the step where it waits", async () => {
    const starts = startsOf(sample);
    const steps = starts.map((start) => start.activity);
    const [counts] = await db.owner(
      `SELECT count(*) FILTER (WHERE stage = 'open')::int AS work, count(*) FILTER (WHERE stage = 'submitted')::int AS review,
          count(*) FILTER (WHERE stage = 'unable')::int AS handle,
          (SELECT count(*) FROM work_requests WHERE status = 'pending')::int AS decide
       FROM assignments JOIN periods ON periods.id = period_id WHERE periods.status = 'open'`,
    );
    const last = starts.filter((start) => start.task?.period === sample.pending);
    assert.deepEqual(
      last.map((start) => [start.activity, start.task, start.official, start.reviewer]),
      [["review", sample.held, "lqthinh", "hmdat"]],
    );
    for (const [activity, count] of Object.entries(counts!)) {
      assert.equal(steps.filter((step) => step === activity).length, count, activity);
      assert.ok(Number(count) > 0, activity);
    }
    assert.equal(steps.length, Object.values(counts!).reduce((sum: number, count) => sum + Number(count), 0));
  });

  test("the command stops when the app already has data", async () => {
    const [row] = await db.superuser(`SELECT ${HAS_DATA} AS has_data`);
    assert.equal(row!.has_data, true);
    await assert.rejects(db.client.query(sql), /đã có dữ liệu của ứng dụng kpi/);
    await db.client.query("ROLLBACK");
  });

  test("the summary line about last month repeats what the app lists before closing it", async () => {
    assert.deepEqual(closingLines(sample.pending, await leftToClose(db, 2026, 11)), [
      "- Tháng 11/2026 chưa tổng hợp và khóa được kết quả vì còn 2 việc chưa xong:",
      `  - Công việc số ${sample.held!.id} của Lê Quang Thịnh đang chờ duyệt.`,
      `  - ${WAITING}.`,
    ]);
    const many = Array.from({ length: 7 }, (_, index) => `Phiếu của người thứ ${index + 1} chưa được gửi`);
    assert.deepEqual(closingLines(sample.pending, many), [
      "- Tháng 11/2026 chưa tổng hợp và khóa được kết quả vì còn 7 việc chưa xong:",
      ...many.slice(0, 5).map((message) => `  - ${message}.`),
      "  - Và 2 việc khác.",
    ]);
  });

  test("personnel staff close last month once the head of the managing body approves the task and confirms the form of the director", async () => {
    const november = await periodId(db, 2026, 11);
    await assert.rejects(
      db.as(PERSONNEL, "SELECT close_period($1)", [november]),
      new RegExp(`vì còn 2 việc chưa xong: Công việc số \\d+ của Lê Quang Thịnh đang chờ duyệt; ${WAITING}$`),
    );
    const [chair] = await db.owner("SELECT id FROM officials WHERE user_id = $1", [CHAIR.sub]);
    const [held] = await db.owner("SELECT reviewer_id, assigned_by FROM assignments WHERE id = $1", [sample.held!.id]);
    assert.deepEqual(held, { reviewer_id: chair!.id, assigned_by: chair!.id });
    const [director] = await db.owner("SELECT id FROM officials WHERE user_id = 'u-lqthinh'");
    assert.deepEqual(await db.as(CHAIR, "SELECT DISTINCT official_id FROM monthly_forms"), [{ official_id: director!.id }]);
    await db.flow("UPDATE assignments SET stage = 'approved', approved_at = now(), approved_by = reviewer_id WHERE id = $1", [sample.held!.id]);
    const confirm = "UPDATE monthly_forms SET reviewer_comment = 'Đồng ý với kết quả tự đánh giá.', confirmed_at = now() WHERE period_id = $1 AND confirmed_at IS NULL RETURNING confirmed_by";
    assert.equal((await db.as(PERSONNEL, confirm, [november])).length, 0);
    assert.deepEqual(await db.as(CHAIR, confirm, [november]), [{ confirmed_by: chair!.id }]);
    const [closed] = await db.as(PERSONNEL, "SELECT close_period($1) AS count", [november]);
    assert.equal(closed!.count, 30);
    await assert.rejects(db.as(PERSONNEL, "SELECT close_period($1)", [await periodId(db, 2026, 12)]), /Chưa tổng hợp và khóa được kết quả tháng 12\/2026/);
  });
});

test("on the run date one official is at risk of falling below 50 points and the warning reaches them and their head", async () => {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
  const { db, sample } = await load(today);
  try {
    const current = await periodId(db, sample.current.year, sample.current.number);
    const risky = await db.as(
      PERSONNEL,
      "SELECT officials.user_id FROM leading_indicators($1) AS lead JOIN officials ON officials.id = lead.official_id WHERE lead.at_risk",
      [current],
    );
    const [warned] = await db.owner("SELECT warn_risks($1) AS count", [current]);
    const notices = await db.superuser("SELECT recipient, link FROM core.notifications WHERE dedup_key LIKE 'risk:%' ORDER BY recipient");
    if (!sample.risk) {
      assert.deepEqual([risky, warned!.count, notices], [[], 0, []]);
      return;
    }
    assert.deepEqual(risky, [{ user_id: "u-ovtai" }]);
    assert.equal(warned!.count, 1);
    assert.deepEqual(notices, [
      { recipient: "u-cmtri", link: "/apps/kpi/progress" },
      { recipient: "u-ovtai", link: "/apps/kpi/my-tasks" },
    ]);
  } finally {
    await db.drop();
  }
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

function directorLeft(sample: Sample): string[] {
  return [`Công việc số ${sample.held!.id} của Lê Quang Thịnh đang chờ duyệt`, WAITING];
}

test("sample data run in January spans two years and leaves only the task and the form of the director in December", async () => {
  const { db, sample } = await load("2027-01-12");
  try {
    assert.deepEqual((await statuses(db)).slice(-3), ["2026/11 closed", "2026/12 open", "2027/1 open"]);
    assert.deepEqual(await leftToClose(db, 2026, 12), directorLeft(sample));
  } finally {
    await db.drop();
  }
});

test("sample data run in February has no closed month and no appeal", async () => {
  const { db, sample } = await load("2027-02-10");
  try {
    assert.deepEqual(await statuses(db), ["2027/1 open", "2027/2 open"]);
    assert.equal(sample.appeals.length, 0);
    assert.deepEqual(await leftToClose(db, 2027, 1), directorLeft(sample));
  } finally {
    await db.drop();
  }
});
