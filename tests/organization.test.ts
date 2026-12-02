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
  assert.equal(await evaluatorOf(org.director.id), org.superior.id);
  assert.equal(await evaluatorOf(org.superior.id), null);
});

test("the agency head has no evaluator while the managing body is not set", async () => {
  await db.owner("UPDATE units SET managed_by = NULL WHERE id = $1", [org.agency]);
  try {
    assert.equal(await evaluatorOf(org.director.id), null);
  } finally {
    await db.owner("UPDATE units SET managed_by = $1 WHERE id = $2", [org.managing, org.agency]);
  }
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

test("the head of the managing body sees only themselves and the agency head", async () => {
  assert.deepEqual(await visible(org.superior), [org.director.id, org.superior.id].sort((a, b) => a - b));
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

test("only the head of the managing body evaluates the agency head, personnel staff no longer stand in", async () => {
  const check = async (person: Person, official: Person, roles = person.caller.roles) => {
    const [row] = await db.as({ ...person.caller, roles }, "SELECT acts_as_evaluator($1) AS ok", [official.id]);
    return row!.ok;
  };
  assert.equal(await check(org.superior, org.director), true);
  assert.equal(await check(org.superior, org.director, ["kpi.cong-chuc"]), false);
  assert.equal(await check(org.hr, org.director), false);
  assert.equal(await check(org.deputyDirector, org.director), false);
  for (const official of [org.deputyDirector, org.headA, org.staffA1, org.hr]) {
    assert.equal(await check(org.superior, official), false);
  }
});

test("a managing body holds only its head, without a job position, and no units below it", async () => {
  const [position] = await db.owner("SELECT job_position_id AS id FROM officials WHERE id = $1", [org.staffA1.id]);
  const refused = [
    ["INSERT INTO units (parent_id, code, name) VALUES ($1, 'UB-VP', 'Văn phòng ủy ban')", [org.managing], /không có đơn vị con/],
    [
      "INSERT INTO officials (full_name, unit_id, title, role, started_on) VALUES ('Phó Chủ tịch', $1, 'Phó Chủ tịch', 'deputy', '2026-01-01')",
      [org.managing],
      /chỉ có người đứng đầu/,
    ],
    ["UPDATE officials SET job_position_id = $1 WHERE id = $2", [position!.id, org.superior.id], /chỉ có người đứng đầu/],
    [
      "INSERT INTO officials (full_name, unit_id, title, role, started_on) VALUES ('Chuyên viên mới', $1, 'Chuyên viên', 'staff', '2026-01-01')",
      [org.unitA],
      /chưa có vị trí việc làm/,
    ],
    ["UPDATE units SET managed_by = $1 WHERE id = $2", [org.managing, org.unitA], /units_managed_by_root/],
    ["UPDATE units SET managed_by = $1 WHERE id = $2", [org.unitA, org.agency], /chỉ có người đứng đầu/],
    ["UPDATE units SET managed_by = $1 WHERE id = $2", [org.agency, org.managing], /không do cơ quan khác quản lý/],
  ] as const;
  for (const [text, values, message] of refused) {
    await assert.rejects(db.owner(text, [...values]), message);
  }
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
  assert.equal(rows[0]!.n, 10);
  await assert.rejects(
    db.as(org.hr.caller, "UPDATE officials SET title = 'Chuyên viên chính' WHERE id = $1", [org.staffA1.id]),
    /permission denied/,
  );
});

test("changes are written to the audit log", async () => {
  const [row] = await db.superuser(
    "SELECT count(*)::int AS n FROM core.audit_log WHERE table_name = 'officials' AND operation = 'INSERT'",
  );
  assert.equal(row!.n, 10);
});
