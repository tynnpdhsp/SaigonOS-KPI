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

test("calls without a token cannot reach the schema of the app", async () => {
  await assert.rejects(db.superuser("SET LOCAL ROLE anon; SELECT count(*) FROM kpi.officials"), /permission denied for schema kpi/);
});
