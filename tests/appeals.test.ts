// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { TestDatabase } from "./support/database.ts";
import { organization, type Organization } from "./support/fixtures.ts";

let db: TestDatabase;
let org: Organization;
let closed: number;
let open: number;
const YEAR = 2031;

async function closeMonth(number: number, totals: Map<number, number>): Promise<number> {
  const [row] = await db.owner("INSERT INTO periods (year, number) VALUES ($1, $2) RETURNING id", [YEAR, number]);
  const id = Number(row!.id);
  const statements: [string, unknown[]][] = [[`SET LOCAL kpi.closing = '${id}'`, []]];
  for (const [official, total] of totals) {
    statements.push([
      `INSERT INTO period_results (period_id, official_id, unit_id, role, absent, assigned, completed, on_time, quality,
           result_points, general_points, total, score_level)
       SELECT $1, id, unit_id, role, false, 1, 1, 1, 1, $3 - 28, 28, $3, 'good' FROM officials WHERE id = $2`,
      [id, official, total],
    ]);
  }
  statements.push(["UPDATE periods SET status = 'closed', closed_at = now(), config_version_id = 1 WHERE id = $1", [id]]);
  await db.ownerTransaction(statements);
  return id;
}

async function notices(recipient: string, key: string): Promise<{ title: string; body: string | null }[]> {
  const rows = await db.superuser(
    "SELECT title, body FROM core.notifications WHERE recipient = $1 AND dedup_key = $2 ORDER BY created_at",
    [recipient, key],
  );
  return rows.map((row) => ({ title: String(row.title), body: (row.body as string | null) ?? null }));
}

async function telegrams(key: string): Promise<string[]> {
  const rows = await db.superuser("SELECT title FROM core.deliveries WHERE channel = 'telegram' AND dedup_key = $1", [key]);
  return rows.map((row) => String(row.title));
}

async function appeal(person: Organization[keyof Organization], target: { period?: number; year?: number }): Promise<number> {
  if (typeof person === "number") {
    throw new Error("cần một công chức");
  }
  const [row] = await db.as(
    person.caller,
    "INSERT INTO appeals (official_id, period_id, year, content) VALUES ($1, $2, $3, $4) RETURNING id",
    [person.id, target.period ?? null, target.year ?? null, "Đề nghị xem xét lại kết quả vì sản phẩm phải làm lại do yêu cầu thay đổi sau khi giao"],
  );
  return Number(row!.id);
}

before(async () => {
  db = await TestDatabase.create();
  org = await organization(db);
  await db.owner("UPDATE officials SET started_on = '2020-01-01'");
  const everyone = [org.director, org.deputyDirector, org.headA, org.deputyA, org.staffA1, org.staffA2, org.headB, org.staffB1, org.hr];
  closed = await closeMonth(10, new Map(everyone.map((person) => [person.id, 80])));
  const [row] = await db.owner("INSERT INTO periods (year, number) VALUES ($1, 11) RETURNING id", [YEAR]);
  open = Number(row!.id);
  await db.as(
    org.director.caller,
    `INSERT INTO annual_ratings (official_id, year, level, average, months, decision_number, decision_date)
     VALUES ($1, $2, 'good', 80, 12, '15/QĐ-SKHCN', make_date($2, 12, 10))`,
    [org.staffA2.id, YEAR],
  );
});

after(async () => {
  await db.drop();
});

test("an appeal sent on a Friday is due on the seventh working day after it, skipping the weekend and the holiday", async () => {
  const [row] = await db.flow(
    `INSERT INTO appeals (official_id, period_id, content, received_on, opened_at)
     VALUES ($1, $2, 'Đề nghị xem xét lại kết quả tháng', '2026-11-20', '2026-11-20 09:00+07') RETURNING due_on::text`,
    [org.staffB1.id, closed],
  );
  assert.equal(row!.due_on, "2026-12-02");
  const [weekday] = await db.superuser("SELECT extract(isodow FROM date '2026-11-20')::integer AS day");
  assert.equal(weekday!.day, 5);
});

test("the server sets the day an appeal is received and nobody changes it or the deadline afterwards", async () => {
  const [row] = await db.as(
    org.staffA1.caller,
    `INSERT INTO appeals (official_id, period_id, content, received_on) VALUES ($1, $2, 'Đề nghị xem xét lại điểm', '2020-01-01')
     RETURNING received_on::text AS received, due_on::text AS due`,
    [org.staffA1.id, closed],
  );
  const [expected] = await db.superuser("SELECT current_date::text AS received, kpi.add_working_days(current_date, 7)::text AS due");
  assert.deepEqual(row, expected);
  await assert.rejects(
    db.as(org.staffA2.caller, "INSERT INTO appeals (official_id, year, content, status) VALUES ($1, $2, 'Không đồng ý', 'accepted')", [
      org.staffA2.id,
      YEAR,
    ]),
    /Kiến nghị mới chỉ ghi/,
  );
  await assert.rejects(
    db.as(org.headA.caller, "UPDATE appeals SET due_on = due_on + 30 WHERE official_id = $1", [org.staffA1.id]),
    /permission denied/,
  );
  await assert.rejects(
    db.owner("UPDATE appeals SET due_on = due_on + 30 WHERE official_id = $1", [org.staffA1.id]),
    /chỉ được ghi một lần/,
  );
  await db.owner("DELETE FROM appeals WHERE official_id = $1", [org.staffA1.id]);
});

test("officials appeal only their own locked months with a score or their decided years, one open appeal for each", async () => {
  await assert.rejects(appeal(org.staffA1, { period: open }), /tháng đã tổng hợp, khóa/);
  await assert.rejects(appeal(org.staffA1, { year: YEAR }), /xếp loại chất lượng năm đã có quyết định/);
  await assert.rejects(
    db.as(org.staffA1.caller, "INSERT INTO appeals (official_id, period_id, content) VALUES ($1, $2, 'Thay người khác')", [
      org.staffA2.id,
      closed,
    ]),
    /row-level security/,
  );
  const first = await appeal(org.staffA1, { period: closed });
  await assert.rejects(appeal(org.staffA1, { period: closed }), /appeals_one_open_period/);
  const yearly = await appeal(org.staffA2, { year: YEAR });
  await assert.rejects(appeal(org.staffA2, { year: YEAR }), /appeals_one_open_year/);
  await db.owner("DELETE FROM appeals WHERE id IN ($1, $2)", [first, yearly]);
});

test("the evaluator resolves appeals on a month and the rater resolves appeals on a year (Article 22)", async () => {
  const monthly = await appeal(org.staffA1, { period: closed });
  const yearly = await appeal(org.staffA2, { year: YEAR });
  const director = await appeal(org.director, { period: closed });
  const rows = await db.as(
    org.director.caller,
    "SELECT id, resolver_id, year, period_number FROM appeal_cases WHERE id IN ($1, $2, $3) ORDER BY id",
    [monthly, yearly, director],
  );
  assert.deepEqual(
    rows.map((row) => [row.resolver_id, row.year, row.period_number]),
    [
      [org.headA.id, YEAR, 10],
      [org.director.id, YEAR, null],
      [org.superior.id, YEAR, 10],
    ],
  );
  const own = await db.as(org.staffA1.caller, "SELECT id FROM appeal_cases ORDER BY id");
  assert.deepEqual(own.map((row) => row.id), [monthly]);
  await db.owner("DELETE FROM appeals WHERE id IN ($1, $2, $3)", [monthly, yearly, director]);
});

test("sending an appeal tells the resolver once without names, and the overdue timer tells the resolver and their leader", async () => {
  const id = await appeal(org.staffA1, { period: closed });
  assert.deepEqual(await db.step("begin_appeal", { appeal_id: id, initiator: "u-staffA2" }), { valid: false });
  const begun = await db.step("begin_appeal", { appeal_id: id, initiator: "u-staffA1" });
  assert.equal(begun!.valid, true);
  assert.equal(begun!.resolver, "u-headA");
  const [row] = await db.owner(
    "SELECT opened_at IS NOT NULL AS opened, due_on::text AS due, to_char(due_on, 'DD/MM/YYYY') AS day FROM appeals WHERE id = $1",
    [id],
  );
  assert.equal(row!.opened, true);
  const [timer] = await db.superuser("SELECT kpi.utc_text(($1::date + 1)::timestamptz + interval '8 hours') AS at", [row!.due]);
  assert.equal(begun!.overdue_at, timer!.at);
  assert.deepEqual(await db.step("begin_appeal", { appeal_id: id, initiator: "u-staffA1" }), { valid: false });
  const title = `Kiến nghị số ${id} chờ giải quyết, hạn ${row!.day}`;
  assert.deepEqual(await notices("u-headA", `appeal:${id}:open`), [{ title, body: null }]);
  assert.deepEqual(await telegrams(`appeal:${id}:open`), [title]);
  assert.doesNotMatch(title, /Chuyên viên|Đề nghị/);

  await db.step("report_appeal_overdue", { appeal_id: id, overdue_at: new Date(Date.now() - 600_000).toISOString() });
  const overdue = `Kiến nghị số ${id} đã quá hạn giải quyết ngày ${row!.day}`;
  for (const recipient of ["u-headA", "u-director"]) {
    assert.deepEqual(await notices(recipient, `appeal:${id}:overdue`), [{ title: overdue, body: null }], recipient);
  }
  assert.deepEqual(await telegrams(`appeal:${id}:overdue`), [overdue]);
});

test("a late timer and an answered appeal send no telegram, and a year appeal goes up to the managing body", async () => {
  const id = await appeal(org.staffA2, { year: YEAR });
  const begun = await db.step("begin_appeal", { appeal_id: id, initiator: "u-staffA2" });
  assert.equal(begun!.resolver, "u-director");
  await db.step("report_appeal_overdue", { appeal_id: id, overdue_at: new Date(Date.now() - 3 * 3_600_000).toISOString() });
  for (const recipient of ["u-director", "u-superior"]) {
    const [notice] = await notices(recipient, `appeal:${id}:overdue`);
    assert.match(notice!.body ?? "", /Chuyên viên A2 về xếp loại chất lượng năm 2031 đã quá hạn/, recipient);
  }
  assert.deepEqual(await telegrams(`appeal:${id}:overdue`), []);
  await db.flow("UPDATE appeals SET status = 'rejected', response = $2, responded_at = now() WHERE id = $1", [
    id,
    "Kết quả xếp loại đã căn cứ đúng điểm trung bình các tháng và ý kiến tại cuộc họp của cơ quan",
  ]);
  const before = await db.superuser("SELECT count(*)::integer AS count FROM core.notifications");
  assert.equal(await db.step("report_appeal_overdue", { appeal_id: id, overdue_at: new Date().toISOString() }), null);
  assert.deepEqual(await db.superuser("SELECT count(*)::integer AS count FROM core.notifications"), before);
});
