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

test("each user sees only their own files and the files shared with them, like the core", async () => {
  const [mine] = await db.superuser("INSERT INTO core.files (owner, name, type, size) VALUES ('user-1', 'a.pdf', 'application/pdf', 10) RETURNING id");
  await db.superuser("INSERT INTO core.files (owner, name, type, size) VALUES ('user-2', 'b.pdf', 'application/pdf', 10)");
  const names = async (sub: string) =>
    (await db.as({ sub, roles: ["kpi.cong-chuc"] }, "SELECT name FROM core.files ORDER BY name")).map((row) => row.name);
  assert.deepEqual(await names("user-1"), ["a.pdf"]);
  assert.deepEqual(await names("user-3"), []);
  await db.superuser("INSERT INTO core.file_shares (file_id, kind, target) VALUES ($1, 'user', 'user-3')", [mine!.id]);
  assert.deepEqual(await names("user-3"), ["a.pdf"]);
});

test("notifications keep one message per key and the app writes only to its own channels", async () => {
  const caller = { sub: "user-1", roles: ["kpi.cong-chuc"] };
  const send = "SELECT core.notify('user-1', 'viec:1', 'Việc số 1 mới được giao', NULL, '/apps/kpi/tasks/1', true) AS id";
  const [first] = await db.as(caller, send);
  const [second] = await db.as(caller, send);
  assert.equal(first!.id, second!.id);
  const [row] = await db.superuser(
    "SELECT (SELECT count(*)::int FROM core.notifications) AS notes, (SELECT count(*)::int FROM core.deliveries) AS telegram",
  );
  assert.deepEqual(row, { notes: 1, telegram: 1 });
  await assert.rejects(db.as(caller, "SELECT core.publish('role:khac.vai-tro', '{}')"), /không gửi được tin/);
  await assert.rejects(db.as(caller, "SELECT core.notify('user-1', 'k', 'Tiêu đề', NULL, 'https://example.com')"), /Đường dẫn/);
});
