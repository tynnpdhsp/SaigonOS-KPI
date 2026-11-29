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

test("api calls see the caller's claims like the core does", async () => {
  const rows = await db.as(
    { sub: "user-1", roles: ["kpi.cong-chuc"] },
    "SELECT core.uid() AS uid, core.has_role('kpi.cong-chuc') AS staff, core.has_role('kpi.lanh-dao') AS leader, current_user AS role",
  );
  assert.deepEqual(rows, [{ uid: "user-1", staff: true, leader: false, role: "kpi_user" }]);
});

test("calls without a token have no user", async () => {
  const rows = await db.as(null, "SELECT core.uid() AS uid, core.has_role('kpi.cong-chuc') AS staff");
  assert.deepEqual(rows, [{ uid: null, staff: false }]);
});
