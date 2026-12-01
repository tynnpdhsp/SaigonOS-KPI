// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { TestDatabase } from "./support/database.ts";
import { organization, type Organization, type Person } from "./support/fixtures.ts";
import { confirmForms, general, leader, OUTSIDE_REASON, period, task } from "./support/work.ts";

let db: TestDatabase;
let org: Organization;
let everyone: Person[];
let march: number;
let april: number;
let future: number;
let tasksOfApril: Map<number, number>;

const REASON = "Đơn vị phối hợp gửi số liệu chậm ba ngày so với kế hoạch đã thống nhất trong tháng";
const FILE = "00000000-0000-4000-8000-000000000001";

before(async () => {
  db = await TestDatabase.create();
  org = await organization(db);
  everyone = [org.director, org.deputyDirector, org.headA, org.deputyA, org.staffA1, org.staffA2, org.headB, org.staffB1, org.hr];
  march = await period(db, 3);
  april = await period(db, 4);
  future = await period(db, 6, 2099);
});

after(async () => {
  await db.drop();
});

async function fullMonth(periodId: number, due: string, points: Record<number, Record<string, number>> = {}): Promise<Map<number, number>> {
  const tasks = new Map<number, number>();
  for (const person of everyone) {
    tasks.set(person.id, await task(db, periodId, person.id, { coefficient: 1, quantity: 1, due, done: 1, doneOn: due }));
    await general(db, periodId, person.id, points[person.id]);
    if (![org.staffA1, org.staffA2, org.staffB1, org.hr].includes(person)) {
      await leader(db, periodId, person.id);
    }
  }
  return tasks;
}

async function blockers(periodId: number): Promise<string[]> {
  const rows = await db.as(org.hr.caller, "SELECT kind, message FROM close_blockers($1)", [periodId]);
  return rows.map((row) => `${row.kind}: ${row.message}`);
}

test("closing waits for the end of the period and lists what is left, person by person", async () => {
  assert.deepEqual((await blockers(future)).slice(0, 1), ["running: Tháng 6/2099 chưa kết thúc, ngày cuối của kỳ là 30/06/2099"]);

  for (const person of everyone.filter((item) => item !== org.headB)) {
    await task(db, march, person.id, { coefficient: 1, quantity: 1, due: "2026-03-20", done: 1, doneOn: "2026-03-20" });
  }
  const [waiting] = await db.flow(
    `INSERT INTO assignments (period_id, official_id, basis, title, output, outside_reason, coefficient, quantity, due_on,
        stage, opened_at, reviewer_id, completed_quantity, completed_on)
     VALUES ($1, $2, 'outside', 'Việc thử', 'Văn bản', $3, 1, 1, '2026-03-25', 'submitted', now(), $4, 1, '2026-03-25') RETURNING id`,
    [march, org.staffA1.id, OUTSIDE_REASON, org.headA.id],
  );
  const [request] = await db.as(
    org.staffB1.caller,
    `INSERT INTO work_requests (period_id, official_id, title, output, coefficient, quantity, due_on, reason)
     VALUES ($1, $2, 'Báo cáo đột xuất', 'Báo cáo', 2, 1, '2026-03-20', $3) RETURNING id`,
    [march, org.staffB1.id, REASON],
  );
  await general(db, march, org.staffA2.id);
  await general(db, march, org.deputyA.id);
  await db.owner("UPDATE monthly_forms SET submitted_at = now() WHERE period_id = $1 AND official_id = $2", [march, org.deputyA.id]);

  const left = await blockers(march);
  assert.deepEqual(left.slice(0, 3), [
    `task: Công việc số ${waiting!.id} của Chuyên viên A1 đang chờ duyệt`,
    `request: Đề xuất số ${request!.id} của Chuyên viên B1 chưa được duyệt`,
    "no_tasks: Trưởng phòng B chưa được giao công việc nào theo kế hoạch trong kỳ",
  ]);
  assert.ok(left.includes("form: Phiếu của Chuyên viên A2 chưa được gửi"));
  assert.ok(left.includes("form: Phiếu của Phó phòng A đang chờ Trưởng phòng A xác nhận"));
  assert.ok(left.includes("form: Giám đốc chưa lập phiếu tháng 3/2026"));
  assert.equal(left.filter((line) => line.startsWith("form:")).length, everyone.length);

  await assert.rejects(db.as(org.headA.caller, "SELECT * FROM close_blockers($1)", [march]), /Chỉ tổ chức cán bộ/);
  await assert.rejects(
    db.as(org.hr.caller, "SELECT close_period($1)", [march]),
    new RegExp(
      `Chưa tổng hợp và khóa được kết quả tháng 3/2026 vì còn ${left.length} việc chưa xong: Công việc số ${waiting!.id} của Chuyên viên A1 đang chờ duyệt; ` +
        `.*; và ${left.length - 5} việc khác$`,
    ),
  );
});

test("a complete month is closed once, keeps its levels and tells every official their total", async () => {
  const tasks = await fullMonth(april, "2026-04-20", { [org.staffB1.id]: { "I.1": 0 } });
  tasksOfApril = tasks;
  await db.flow(
    `INSERT INTO work_actions (assignment_id, official_id, kind, actor_id, completed_quantity, files, saved_at, committed_at)
     VALUES ($1, $2, 'report', $2, 1, ARRAY[$3::uuid], '2026-04-20 09:00', '2026-04-20 09:00')`,
    [tasks.get(org.staffA1.id), org.staffA1.id, FILE],
  );
  await confirmForms(db, april, org.hr.id);
  assert.deepEqual(await blockers(april), []);
  const [closed] = await db.as(org.hr.caller, "SELECT close_period($1) AS n", [april]);
  assert.equal(closed!.n, everyone.length);

  const levels = await db.owner("SELECT official_id, total::float, score_level FROM period_results WHERE period_id = $1 ORDER BY official_id", [april]);
  assert.deepEqual(
    levels.map((row) => [row.official_id, row.total, row.score_level]),
    everyone.map((person) => [person.id, person === org.staffB1 ? 95 : 100, "excellent"]),
  );
  const notices = await db.superuser("SELECT recipient, title, body, link FROM core.notifications WHERE dedup_key = $1 ORDER BY recipient", [
    `period:${april}:closed`,
  ]);
  assert.equal(notices.length, everyone.length);
  const own = notices.find((row) => row.recipient === org.staffB1.caller.sub)!;
  assert.deepEqual(own, {
    recipient: org.staffB1.caller.sub,
    title: "Kết quả tháng 4/2026 đã được tổng hợp và khóa",
    body: "Tổng điểm theo dõi, đánh giá tháng 4/2026 của bạn là 95,00 điểm.",
    link: `/apps/kpi/my-scores?period=${april}`,
  });
  const [telegram] = await db.superuser("SELECT count(*)::int AS n FROM core.deliveries WHERE dedup_key = $1 AND channel = 'telegram'", [
    `period:${april}:closed`,
  ]);
  assert.equal(telegram!.n, 0);
  const live = await db.superuser("SELECT channel FROM core.outbox WHERE data = $1::jsonb ORDER BY channel", [JSON.stringify({ period: april })]);
  assert.deepEqual(
    live.map((row) => row.channel),
    ["role:kpi.lanh-dao", "role:kpi.to-chuc-can-bo"],
  );

  await assert.rejects(db.as(org.hr.caller, "SELECT close_period($1)", [april]), (error: { code?: string; message: string }) => {
    assert.equal(error.code, "PT409");
    assert.match(error.message, /^Kết quả tháng 4\/2026 đã được tổng hợp và khóa lúc \d\d:\d\d ngày \d\d\/\d\d\/\d{4}$/);
    return true;
  });
  const [again] = await db.owner("SELECT count(*)::int AS n FROM period_results WHERE period_id = $1", [april]);
  assert.equal(again!.n, everyone.length);
});

test("the lake gets a month only once the app has closed it, each score with the tasks and files behind it", async () => {
  await db.superuser("GRANT USAGE ON SCHEMA kpi TO lake");
  await db.superuser("GRANT SELECT ON kpi.period_snapshot TO lake");
  const read = async (view: string, periodId: number) => {
    await db.client.query("BEGIN");
    try {
      await db.client.query("SET LOCAL ROLE lake");
      const result = await db.client.query(`SELECT * FROM kpi.${view} WHERE period_id = $1`, [periodId]);
      await db.client.query("COMMIT");
      return result.rows as Record<string, unknown>[];
    } catch (error) {
      await db.client.query("ROLLBACK");
      throw error;
    }
  };
  const open = await read("period_snapshot", march);
  assert.equal(open.length, 1, "an open period gives one row without a closing time, so the lake keeps waiting");
  assert.deepEqual([open[0]!.closed_at, open[0]!.official_id, open[0]!.tasks], [null, null, null]);

  const closed = await read("period_snapshot", april);
  assert.equal(closed.length, everyone.length);
  assert.ok(closed.every((row) => row.closed_at !== null && row.score_level === "excellent" && String(row.period_end) !== ""));
  type Line = { assignment_id: number; report_id: number | null; report_files: string[] | null };
  const lines = (official: number) => closed.find((row) => row.official_id === official)!.tasks as Line[];
  assert.deepEqual(
    lines(org.staffA1.id).map((line) => [line.assignment_id, line.report_files]),
    [[tasksOfApril.get(org.staffA1.id), [FILE]]],
  );
  assert.ok(everyone.filter((person) => person !== org.staffA1).every((person) => lines(person.id).every((line) => line.report_id === null)));
  const [dropped] = await db.superuser("SELECT to_regclass('kpi.task_snapshot') AS view");
  assert.equal(dropped!.view, null);

  await assert.rejects(db.as(org.hr.caller, "SELECT * FROM period_snapshot"), /permission denied/);
});

test("new thresholds apply to open months only, closed months keep the level stored at closing", async () => {
  await db.owner("INSERT INTO config_versions (note, excellent_from, good_from) VALUES ('Ngưỡng thử', 96, 80)");
  const [row] = await db.owner(
    "SELECT score_level FROM period_results WHERE period_id = $1 AND official_id = $2",
    [april, org.staffB1.id],
  );
  assert.equal(row!.score_level, "excellent");
  const [open] = await db.owner("SELECT score_level(95, current_config()) AS level");
  assert.equal(open!.level, "good");
});
