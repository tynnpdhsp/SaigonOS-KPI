// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { type Row, TestDatabase } from "./support/database.ts";
import { organization, type Organization } from "./support/fixtures.ts";

let db: TestDatabase;
let org: Organization;
let specialists: number[];
let year = 2030;

before(async () => {
  db = await TestDatabase.create();
  org = await organization(db);
  const extra: number[] = [];
  for (let i = 1; i <= 6; i++) {
    const [row] = await db.owner(
      `INSERT INTO officials (user_id, full_name, unit_id, job_position_id, title, role, started_on)
       SELECT $1, $2, $3, job_position_id, 'Chuyên viên', 'staff', '2020-01-01' FROM officials WHERE id = $4 RETURNING id`,
      [`u-extra-${i}`, `Chuyên viên bổ sung ${i}`, org.unitA, org.staffA1.id],
    );
    extra.push(Number(row!.id));
  }
  await db.owner("UPDATE officials SET started_on = '2020-01-01'");
  specialists = [org.staffA1.id, org.staffA2.id, org.staffB1.id, org.hr.id, ...extra];
});

after(async () => {
  await db.drop();
});

beforeEach(() => {
  year += 1;
});

async function closedMonths(totals: Map<number, number>, months = 12, skip: Map<number, number> = new Map()): Promise<void> {
  for (let number = 1; number <= months; number++) {
    const [row] = await db.owner("INSERT INTO periods (year, number) VALUES ($1, $2) RETURNING id", [year, number]);
    const id = Number(row!.id);
    const statements: [string, unknown[]][] = [[`SET LOCAL kpi.closing = '${id}'`, []]];
    for (const [official, total] of totals) {
      const value = number <= (skip.get(official) ?? 0) ? null : total;
      statements.push([
        `INSERT INTO period_results (period_id, official_id, unit_id, role, absent, assigned, completed, on_time, quality, total)
         SELECT $1, id, unit_id, role, false, 1, 1, 1, 1, $3 FROM officials WHERE id = $2`,
        [id, official, value],
      ]);
    }
    statements.push(["UPDATE periods SET status = 'closed', closed_at = now(), config_version_id = 1 WHERE id = $1", [id]]);
    await db.ownerTransaction(statements);
  }
}

async function proposals(): Promise<Map<number, Row>> {
  const rows = await db.as(
    org.hr.caller,
    "SELECT official_id, months, average::float, eligible, proposed_level, capped, tied, limited_by_org FROM annual_proposals($1)",
    [year],
  );
  return new Map(rows.map((row) => [Number(row.official_id), row]));
}

function everyoneAt(total: number): Map<number, number> {
  return new Map(specialists.map((id) => [id, total]));
}

test("levels follow the thresholds of Article 20", async () => {
  const totals = everyoneAt(60);
  totals.set(specialists[0]!, 75);
  totals.set(specialists[1]!, 49.9);
  await closedMonths(totals);
  const map = await proposals();
  assert.equal(map.get(specialists[0]!)!.proposed_level, "good");
  assert.equal(map.get(specialists[1]!)!.proposed_level, "fail");
  assert.equal(map.get(specialists[2]!)!.proposed_level, "pass");
});

test("at most one in six of those from 70 points is excellent, so excellent stays within 20 percent of good", async () => {
  const totals = everyoneAt(80);
  totals.set(specialists[0]!, 99);
  totals.set(specialists[1]!, 97);
  totals.set(specialists[2]!, 95);
  await closedMonths(totals);
  const map = await proposals();
  assert.equal(map.get(specialists[0]!)!.proposed_level, "excellent");
  for (const id of [specialists[1]!, specialists[2]!]) {
    assert.deepEqual([map.get(id)!.proposed_level, map.get(id)!.capped, map.get(id)!.tied], ["good", true, false]);
  }
  const excellent = [...map.values()].filter((row) => row.proposed_level === "excellent").length;
  const good = [...map.values()].filter((row) => row.proposed_level === "good").length;
  assert.ok(excellent <= 0.2 * good, `${excellent} xuất sắc so với ${good} tốt`);
});

test("people tied at the edge of the cap are all held back for the leader to decide", async () => {
  const totals = everyoneAt(80);
  totals.set(specialists[0]!, 99);
  totals.set(specialists[1]!, 99);
  await closedMonths(totals);
  const map = await proposals();
  for (const id of [specialists[0]!, specialists[1]!]) {
    assert.deepEqual([map.get(id)!.proposed_level, map.get(id)!.tied], ["good", true]);
  }
});

test("an outstanding organisation may reach 25 percent", async () => {
  const totals = everyoneAt(80);
  totals.set(specialists[0]!, 99);
  totals.set(specialists[1]!, 97);
  totals.set(specialists[2]!, 95);
  await closedMonths(totals);
  await db.owner("INSERT INTO org_ratings (unit_id, year, level, outstanding) VALUES ($1, $2, 'excellent', true)", [org.agency, year]);
  const map = await proposals();
  assert.deepEqual(
    [map.get(specialists[0]!)!.proposed_level, map.get(specialists[1]!)!.proposed_level, map.get(specialists[2]!)!.proposed_level],
    ["excellent", "excellent", "good"],
  );
});

test("fewer than six months gives no rating unless the gap is sick or maternity leave", async () => {
  const totals = everyoneAt(80);
  await closedMonths(totals, 12, new Map([[specialists[0]!, 7], [specialists[1]!, 7]]));
  await db.owner("INSERT INTO absences (official_id, year, month, reason) VALUES ($1, $2, 3, 'maternity')", [specialists[1]!, year]);
  const map = await proposals();
  assert.deepEqual([map.get(specialists[0]!)!.months, map.get(specialists[0]!)!.eligible, map.get(specialists[0]!)!.proposed_level], [5, false, null]);
  assert.deepEqual([map.get(specialists[1]!)!.eligible, map.get(specialists[1]!)!.proposed_level], [true, "good"]);
});

test("discipline in the year means the duties were not completed", async () => {
  const totals = everyoneAt(80);
  totals.set(specialists[0]!, 95);
  await closedMonths(totals);
  await db.owner(
    "INSERT INTO rating_conditions (official_id, year, kind, decided_on, note) VALUES ($1, $2, 'discipline', make_date($2, 6, 1), 'Khiển trách')",
    [specialists[0]!, year],
  );
  const map = await proposals();
  assert.equal(map.get(specialists[0]!)!.proposed_level, "fail");
});

test("a head is not rated above their organisation", async () => {
  const totals = new Map([[org.headA.id, 95], [org.headB.id, 75]]);
  await closedMonths(totals);
  await db.owner("INSERT INTO org_ratings (unit_id, year, level) VALUES ($1, $2, 'pass')", [org.unitA, year]);
  const map = await proposals();
  assert.deepEqual([map.get(org.headA.id)!.proposed_level, map.get(org.headA.id)!.limited_by_org], ["pass", true]);
  assert.deepEqual([map.get(org.headB.id)!.proposed_level, map.get(org.headB.id)!.limited_by_org], ["good", false]);
});

async function file(name: string): Promise<string> {
  const [row] = await db.superuser(
    "INSERT INTO core.files (owner, name, type, size, status) VALUES ('u-hr', $1, 'application/pdf', 1000, 'clean') RETURNING id::text",
    [name],
  );
  for (const role of ["kpi.lanh-dao", "kpi.cap-tren"]) {
    await db.superuser("INSERT INTO core.file_shares (file_id, kind, target) VALUES ($1, 'role', $2)", [row!.id, role]);
  }
  return String(row!.id);
}

async function propose(official: number, level: string, party = false): Promise<void> {
  const minutes = await file(`bien-ban-${official}.pdf`);
  const opinion = party ? await file(`y-kien-cap-uy-${official}.pdf`) : null;
  await db.as(
    org.hr.caller,
    "INSERT INTO annual_dossiers (official_id, year, minutes_file, party_file, proposed_level) VALUES ($1, $2, $3, $4, $5)",
    [official, year, minutes, opinion, level],
  );
}

const DECIDE = `INSERT INTO annual_ratings (official_id, year, level, average, months, decision_number, decision_date)
  VALUES ($1, $2, $3, 100, 12, '125/QĐ-SKHCN', make_date($2, 12, 10)) RETURNING version, decided_by, average::float, months, self_level`;

test("officials fill in their own form 02 for the year, dated by the server, until personnel staff propose a level", async () => {
  await closedMonths(everyoneAt(80));
  await assert.rejects(
    db.as(org.staffA1.caller, "INSERT INTO annual_forms (official_id, year, self_level) VALUES ($1, $2, 'good')", [org.staffA2.id, year]),
    /row-level security/,
  );
  const [row] = await db.as(
    org.staffA1.caller,
    "INSERT INTO annual_forms (official_id, year, self_level, submitted_at) VALUES ($1, $2, 'excellent', '2020-01-01') RETURNING submitted_at > now() - interval '1 minute' AS fresh",
    [org.staffA1.id, year],
  );
  assert.equal(row!.fresh, true);
  await db.as(org.staffA1.caller, "UPDATE annual_forms SET self_level = 'good' WHERE official_id = $1", [org.staffA1.id]);
  await propose(org.staffA1.id, "good");
  await assert.rejects(
    db.as(org.staffA1.caller, "UPDATE annual_forms SET self_level = 'excellent' WHERE official_id = $1", [org.staffA1.id]),
    /đã đề xuất mức xếp loại năm/,
  );
  const [decided] = await db.as(org.director.caller, DECIDE, [org.staffA1.id, year, "good"]);
  assert.deepEqual(decided, { version: 1, decided_by: org.director.id, average: 80, months: 12, self_level: "good" });
});

test("a year with fewer than six months of results gives no form and no rating", async () => {
  await closedMonths(everyoneAt(80), 5);
  await assert.rejects(
    db.as(org.staffA1.caller, "INSERT INTO annual_forms (official_id, year, self_level) VALUES ($1, $2, 'good')", [org.staffA1.id, year]),
    /mới có 5 tháng có kết quả trong năm, chưa đủ 06 tháng/,
  );
  await assert.rejects(propose(org.staffA1.id, "good"), /chưa đủ 06 tháng/);
});

test("personnel staff propose only with the meeting minutes, the party opinion for the agency leaders and a level the score allows", async () => {
  await closedMonths(new Map([...everyoneAt(80), [org.director.id, 85], [org.deputyDirector.id, 85]]));
  await assert.rejects(
    db.as(org.headA.caller, "INSERT INTO annual_dossiers (official_id, year, minutes_file) VALUES ($1, $2, $3)", [
      org.staffA1.id,
      year,
      await file("bien-ban.pdf"),
    ]),
    /Chỉ tổ chức cán bộ lập hồ sơ/,
  );
  await assert.rejects(
    db.as(org.hr.caller, "INSERT INTO annual_dossiers (official_id, year, proposed_level) VALUES ($1, $2, 'good')", [org.staffA1.id, year]),
    /Phải tải lên biên bản họp/,
  );
  await assert.rejects(propose(org.deputyDirector.id, "good"), /cần ý kiến của cấp ủy/);
  await assert.rejects(propose(org.staffA1.id, "excellent"), /mức xếp loại phải là Hoàn thành tốt nhiệm vụ/);
  await assert.rejects(propose(org.hr.id, "good"), /Không tự lập hồ sơ/);
  const [foreign] = await db.superuser(
    "INSERT INTO core.files (owner, name, type, size, status) VALUES ('u-staffA1', 'tu-nop.pdf', 'application/pdf', 10, 'clean') RETURNING id::text",
  );
  await assert.rejects(
    db.as(org.hr.caller, "INSERT INTO annual_dossiers (official_id, year, minutes_file) VALUES ($1, $2, $3)", [org.staffA2.id, year, foreign!.id]),
    /Không tìm thấy file biên bản họp/,
  );
  await propose(org.deputyDirector.id, "good", true);
  await propose(org.staffA2.id, "good");
  const [row] = await db.as(org.staffA2.caller, "SELECT proposed_level, proposed_by FROM annual_dossiers WHERE year = $1", [year]);
  assert.deepEqual(row, { proposed_level: "good", proposed_by: org.hr.id });
});

test("the rater decides after the proposal, at the level the score allows, and a decision over the 20 percent cap is refused", async () => {
  const totals = everyoneAt(80);
  totals.set(specialists[0]!, 99);
  totals.set(specialists[1]!, 97);
  totals.set(specialists[2]!, 95);
  await closedMonths(totals);
  await assert.rejects(db.as(org.director.caller, DECIDE, [specialists[0]!, year, "excellent"]), /chưa tổng hợp hồ sơ và đề xuất/);
  for (const official of specialists.slice(0, 3)) {
    await propose(official, "good");
  }
  await propose(specialists[4]!, "good");
  const [first] = await db.as(org.director.caller, DECIDE, [specialists[0]!, year, "excellent"]);
  assert.deepEqual([first!.version, first!.average, first!.months], [1, 99, 12]);
  await assert.rejects(
    db.as(org.director.caller, DECIDE, [specialists[1]!, year, "excellent"]),
    /đã có 1 người hoàn thành xuất sắc nhiệm vụ, tối đa là 1 người theo tỷ lệ ở khoản 5 Điều 20/,
  );
  await db.as(org.director.caller, DECIDE, [specialists[1]!, year, "good"]);
  await assert.rejects(db.as(org.director.caller, DECIDE, [specialists[2]!, year, "pass"]), /chỉ được là Hoàn thành xuất sắc nhiệm vụ hoặc Hoàn thành tốt nhiệm vụ/);
  await assert.rejects(db.as(org.director.caller, DECIDE, [specialists[4]!, year, "excellent"]), /mức xếp loại phải là Hoàn thành tốt nhiệm vụ/);
  await assert.rejects(db.as(org.director.caller, DECIDE, [specialists[0]!, year, "excellent"]), /chỉ thay quyết định cũ khi giải quyết kiến nghị/);
  await assert.rejects(db.as(org.director.caller, "UPDATE annual_ratings SET level = 'fail'"), /permission denied/);
  await assert.rejects(db.superuser("UPDATE kpi.annual_ratings SET level = 'fail'"), /chỉ cho phép thêm dòng/);
  await assert.rejects(
    db.as(org.hr.caller, "UPDATE annual_dossiers SET proposal_note = 'Sửa sau' WHERE official_id = $1", [specialists[0]!]),
    /không sửa được nữa/,
  );
});

test("a decision is announced to the official and published to everyone in the agency", async () => {
  await closedMonths(everyoneAt(80));
  await propose(org.staffB1.id, "good");
  await db.as(org.director.caller, DECIDE, [org.staffB1.id, year, "good"]);
  const [notice] = await db.superuser("SELECT title, body FROM core.notifications WHERE recipient = 'u-staffB1' AND dedup_key = $1", [
    `annual:${year}:1`,
  ]);
  assert.equal(notice!.title, `Đã có quyết định xếp loại chất lượng năm ${year}`);
  assert.match(String(notice!.body), /là Hoàn thành tốt nhiệm vụ, theo Quyết định số 125\/QĐ-SKHCN ngày 10\/12\//);
  const published = await db.as(org.staffA1.caller, "SELECT full_name, unit_name, level, decision_number FROM published_ratings($1)", [year]);
  assert.deepEqual(published, [{ full_name: "Chuyên viên B1", unit_name: "Phòng PB", level: "good", decision_number: "125/QĐ-SKHCN" }]);
  assert.deepEqual(await db.as({ sub: "u-outsider", roles: ["kpi.cong-chuc"] }, "SELECT * FROM published_ratings($1)", [year]), []);
});

test("the head of the managing body rates the agency head, the agency head rates everyone else (Article 10)", async () => {
  await closedMonths(new Map([...everyoneAt(80), [org.director.id, 80], [org.deputyDirector.id, 80], [org.headA.id, 80], [org.deputyA.id, 80]]));
  for (const official of [org.director, org.deputyDirector]) {
    await propose(official.id, "good", true);
  }
  for (const official of [org.headA, org.deputyA]) {
    await propose(official.id, "good");
  }
  await db.flow(
    "INSERT INTO annual_dossiers (official_id, year, minutes_file, proposed_level, proposed_at) VALUES ($1, $2, $3, 'good', now())",
    [org.hr.id, year, await file("bien-ban-to-chuc.pdf")],
  );
  const [director] = await db.as(org.superior.caller, DECIDE, [org.director.id, year, "good"]);
  assert.equal(director!.decided_by, org.superior.id);
  for (const official of [org.deputyDirector, org.headA, org.deputyA, org.hr]) {
    const [row] = await db.as(org.director.caller, DECIDE, [official.id, year, "good"]);
    assert.equal(row!.decided_by, org.director.id);
  }
  await propose(org.staffA1.id, "good");
  const refused = [
    [org.superior, org.staffA1],
    [org.deputyDirector, org.staffA1],
    [org.hr, org.staffA1],
    [org.headA, org.staffA1],
  ] as const;
  for (const [person, official] of refused) {
    await assert.rejects(
      db.as(person.caller, DECIDE, [official.id, year, "good"]),
      /Chỉ Giám đốc quyết định xếp loại của công chức này/,
      `${person.caller.sub} → ${official.id}`,
    );
  }
  await assert.rejects(db.as(org.director.caller, DECIDE, [org.director.id, year, "good"]), /Không tự quyết định/);
  await assert.rejects(
    db.as({ ...org.director.caller, roles: ["kpi.cong-chuc"] }, DECIDE, [org.staffA1.id, year, "good"]),
    /Chỉ Giám đốc quyết định xếp loại/,
  );
  assert.ok(!(await proposals()).has(org.superior.id));
});
