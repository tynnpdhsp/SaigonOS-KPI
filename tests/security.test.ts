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

test("every table has row-level security and writes to the audit log", async () => {
  const rows = await db.superuser(
    `SELECT c.relname AS name, c.relrowsecurity AS rls,
        EXISTS (SELECT FROM pg_trigger AS t WHERE t.tgrelid = c.oid AND t.tgname = 'audit') AS audited
     FROM pg_class AS c JOIN pg_namespace AS n ON n.oid = c.relnamespace
     WHERE n.nspname = 'kpi' AND c.relkind = 'r' ORDER BY c.relname`,
  );
  assert.ok(rows.length >= 20, `chỉ có ${rows.length} bảng`);
  assert.deepEqual(
    rows.filter((row) => !row.rls || !row.audited),
    [],
  );
});

test("the api role cannot truncate, reference or add triggers to any table", async () => {
  const rows = await db.superuser(
    `SELECT table_name, privilege_type FROM information_schema.role_table_grants
     WHERE grantee = 'kpi_user' AND table_schema = 'kpi' AND privilege_type IN ('TRUNCATE', 'REFERENCES', 'TRIGGER')`,
  );
  assert.deepEqual(rows, []);
});

test("functions that read every row are declared by the owner and keep an empty search path", async () => {
  const rows = await db.superuser(
    `SELECT p.proname AS name
     FROM pg_proc AS p JOIN pg_namespace AS n ON n.oid = p.pronamespace
     WHERE n.nspname = 'kpi' AND p.prosecdef AND pg_get_userbyid(p.proowner) = 'kpi'
        AND NOT coalesce(p.proconfig @> ARRAY['search_path=""'], false)`,
  );
  assert.deepEqual(rows, []);
});

test("the api role can call only the functions that the api, the views and the policies need", async () => {
  const rows = await db.superuser(
    `SELECT p.proname AS name
     FROM pg_proc AS p JOIN pg_namespace AS n ON n.oid = p.pronamespace
     WHERE n.nspname = 'kpi' AND has_function_privilege('kpi_user', p.oid, 'EXECUTE')
     ORDER BY p.proname`,
  );
  assert.deepEqual(
    rows.map((row) => row.name),
    [
      "acts_as_evaluator",
      "annual_document",
      "annual_proposals",
      "appeal_resolver",
      "apply_catalog_proposal",
      "approve_catalog",
      "average_results",
      "can_evaluate",
      "can_rate",
      "choose_standard",
      "close_blockers",
      "close_period",
      "coefficient",
      "current_config",
      "dashboard_people",
      "dashboard_summary",
      "dashboard_trend",
      "decide_appeal",
      "decide_request",
      "handle_unable",
      "import_catalog",
      "is_overseer",
      "leading_indicators",
      "me",
      "missing_documents",
      "monthly_document",
      "period_config",
      "period_scores",
      "published_ratings",
      "record_agent_call",
      "record_annual_document",
      "record_monthly_document",
      "report_assignment",
      "report_unable",
      "results_summary",
      "return_catalog",
      "review_assignment",
      "save_catalog_proposal",
      "set_agent",
      "submit_catalog",
      "visible_officials",
    ],
  );
});

test("policies that read by official work out the visible officials once per query", async () => {
  const rows = await db.superuser(
    `SELECT tablename AS name, qual FROM pg_policies
     WHERE schemaname = 'kpi' AND cmd = 'SELECT' AND qual LIKE '%official_id%'
     ORDER BY tablename`,
  );
  assert.ok(rows.length >= 9, `chỉ có ${rows.length} policy`);
  for (const row of rows) {
    assert.match(String(row.qual), /^\(official_id = ANY \(\( SELECT (kpi\.)?visible_officials\(\) AS visible_officials\)::integer\[\]\)\)$/, String(row.name));
  }
  const plan = await db.as(
    { sub: "u-nobody", roles: ["kpi.cong-chuc"] },
    "EXPLAIN (COSTS OFF) SELECT official_id FROM assignments",
  );
  const text = plan.map((line) => String(line["QUERY PLAN"])).join("\n");
  assert.match(text, /InitPlan/);
  assert.doesNotMatch(text, /Filter: .*visible_officials\(\)/);
});

test("functions that read results also work out the visible officials once", async () => {
  const rows = await db.superuser(
    `SELECT p.proname AS name, pg_get_functiondef(p.oid) AS body
     FROM pg_proc AS p JOIN pg_namespace AS n ON n.oid = p.pronamespace
     WHERE n.nspname = 'kpi' AND p.proname IN ('period_scores', 'average_results', 'annual_proposals', 'results_summary', 'leading_indicators')`,
  );
  assert.equal(rows.length, 5);
  for (const row of rows) {
    assert.match(String(row.body), /= ANY \(\(SELECT kpi\.visible_officials\(\)\)::integer\[\]\)/, String(row.name));
  }
});

test("no function of the app calls set_config, which the core keeps for itself", async () => {
  const rows = await db.superuser(
    `WITH app AS MATERIALIZED (
        SELECT p.oid, p.proname
        FROM pg_proc AS p JOIN pg_namespace AS n ON n.oid = p.pronamespace
        WHERE n.nspname = 'kpi' AND p.prokind IN ('f', 'p')
     )
     SELECT proname AS name FROM app WHERE pg_get_functiondef(oid) ILIKE '%set_config%'`,
  );
  assert.deepEqual(rows, []);
});

test("calls without a token cannot reach the schema of the app", async () => {
  await assert.rejects(db.superuser("SET LOCAL ROLE anon; SELECT count(*) FROM kpi.officials"), /permission denied for schema kpi/);
});
