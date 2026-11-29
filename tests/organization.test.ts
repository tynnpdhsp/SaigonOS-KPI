// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { TestDatabase } from "./support/database.ts";
import { organization, type Organization, type Person } from "./support/fixtures.ts";

let db: TestDatabase;
let org: Organization;

before(async () => {
  db = await TestDatabase.create();
  org = await organization(db);
});

after(async () => {
  await db.drop();
});

async function evaluatorOf(id: number): Promise<unknown> {
  const [row] = await db.owner("SELECT evaluator_of($1) AS id", [id]);
  return row!.id;
}

test("evaluators follow Article 10 of Decree 335", async () => {
  assert.equal(await evaluatorOf(org.staffA1.id), org.headA.id);
  assert.equal(await evaluatorOf(org.deputyA.id), org.headA.id);
  assert.equal(await evaluatorOf(org.headA.id), org.director.id);
  assert.equal(await evaluatorOf(org.deputyDirector.id), org.director.id);
  assert.equal(await evaluatorOf(org.hr.id), org.director.id);
  assert.equal(await evaluatorOf(org.director.id), null);
});

async function visible(person: Person): Promise<number[]> {
  const [row] = await db.as(person.caller, "SELECT visible_officials() AS ids");
  return (row!.ids as number[]).map(Number);
}

test("a civil servant sees only their own records", async () => {
  assert.deepEqual(await visible(org.staffA1), [org.staffA1.id]);
});

test("a department head sees their department and nothing else", async () => {
  const department = [org.headA, org.deputyA, org.staffA1, org.staffA2].map((person) => person.id).sort((a, b) => a - b);
  assert.deepEqual(await visible(org.headA), department);
});

test("a deputy of a department sees only their own records", async () => {
  assert.deepEqual(await visible(org.deputyA), [org.deputyA.id]);
});

test("personnel staff and leaders see the whole agency", async () => {
  const [row] = await db.owner("SELECT array_agg(id ORDER BY id) AS ids FROM officials");
  for (const person of [org.hr, org.director]) {
    assert.deepEqual(await visible(person), (row!.ids as number[]).map(Number));
  }
});

test("calls without a known official see nobody", async () => {
  assert.deepEqual(await visible({ id: 0, caller: { sub: "u-unknown", roles: ["kpi.cong-chuc"] } }), []);
});

test("only the evaluator may evaluate", async () => {
  const [byHead] = await db.as(org.headA.caller, "SELECT can_evaluate($1) AS ok", [org.staffA1.id]);
  const [byOtherHead] = await db.as(org.headB.caller, "SELECT can_evaluate($1) AS ok", [org.staffA1.id]);
  const [byPeer] = await db.as(org.staffA2.caller, "SELECT can_evaluate($1) AS ok", [org.staffA1.id]);
  assert.deepEqual([byHead!.ok, byOtherHead!.ok, byPeer!.ok], [true, false, false]);
});

test("deputies supervise people below them only", async () => {
  await db.owner("INSERT INTO supervision (deputy_id, official_id) VALUES ($1, $2), ($3, $4)", [
    org.deputyDirector.id,
    org.headA.id,
    org.deputyA.id,
    org.staffA1.id,
  ]);
  const refused = [
    [org.deputyA.id, org.headA.id, /không phụ trách người đứng đầu/],
    [org.deputyA.id, org.staffB1.id, /thuộc đơn vị của mình/],
    [org.staffA1.id, org.staffA2.id, /Chỉ cấp phó/],
  ] as const;
  for (const [deputy, official, message] of refused) {
    await assert.rejects(
      db.owner("INSERT INTO supervision (deputy_id, official_id) VALUES ($1, $2)", [deputy, official]),
      message,
    );
  }
});

test("a unit has one active head", async () => {
  await assert.rejects(
    db.owner(
      `INSERT INTO officials (full_name, unit_id, job_position_id, title, role, started_on)
       SELECT 'Trưởng phòng thứ hai', $1, job_position_id, 'Trưởng phòng', 'head', '2026-01-01' FROM officials WHERE id = $2`,
      [org.unitA, org.headA.id],
    ),
    /officials_one_head/,
  );
});

test("the api reads the directory but cannot change it", async () => {
  const rows = await db.as(org.staffA1.caller, "SELECT count(*)::int AS n FROM officials");
  assert.equal(rows[0]!.n, 9);
  await assert.rejects(
    db.as(org.hr.caller, "UPDATE officials SET title = 'Chuyên viên chính' WHERE id = $1", [org.staffA1.id]),
    /permission denied/,
  );
});

test("changes are written to the audit log", async () => {
  const [row] = await db.superuser(
    "SELECT count(*)::int AS n FROM core.audit_log WHERE table_name = 'officials' AND operation = 'INSERT'",
  );
  assert.equal(row!.n, 9);
});
