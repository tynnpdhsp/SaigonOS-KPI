// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { approvedCatalog } from "./support/catalog.ts";
import { type Row, TestDatabase } from "./support/database.ts";
import { organization, type Organization, type Person } from "./support/fixtures.ts";
import { period } from "./support/work.ts";

let db: TestDatabase;
let org: Organization;
let products: number[];
let november: number;

const LONG = "Đơn vị phối hợp gửi số liệu chậm ba ngày so với kế hoạch đã thống nhất trong tháng";

before(async () => {
  db = await TestDatabase.create();
  org = await organization(db);
  ({ products } = await approvedCatalog(db));
  november = await period(db, 11);
  await db.owner("UPDATE officials SET email = $2 WHERE id = $1", [org.headA.id, "truong.phong.a@example.com"]);
  await db.owner("UPDATE officials SET email = $2 WHERE id = $1", [org.staffA1.id, "chuyen.vien.a1@example.com"]);
});

after(async () => {
  await db.drop();
});

async function assign(person: Person, title: string, due = "2026-11-20", periodId = november): Promise<number> {
  const [row] = await db.as(
    org.headA.caller,
    "INSERT INTO assignments (period_id, official_id, product_id, title, quantity, due_on) VALUES ($1, $2, $3, $4, 2, $5) RETURNING id",
    [periodId, person.id, products[0], title, due],
  );
  return Number(row!.id);
}

async function open(person: Person, title: string, due?: string, periodId?: number): Promise<Row> {
  const task = await assign(person, title, due, periodId);
  const result = await db.step("begin_flow", { assignment_id: task, initiator: org.headA.caller.sub });
  assert.equal(result!.valid, true);
  return result!;
}

async function upload(owner: Person, reviewer: Person): Promise<string> {
  const [row] = await db.superuser(
    "INSERT INTO core.files (owner, name, type, size, status) VALUES ($1, 'san-pham.pdf', 'application/pdf', 1000, 'clean') RETURNING id",
    [owner.caller.sub],
  );
  await db.superuser("INSERT INTO core.file_shares (file_id, kind, target) VALUES ($1, 'user', $2)", [row!.id, reviewer.caller.sub]);
  return String(row!.id);
}

async function report(person: Person, flow: Row, done = 2): Promise<Row> {
  await db.as(person.caller, "SELECT report_assignment($1, $2, $3::uuid[])", [flow.assignment_id, done, [await upload(person, org.headA)]]);
  return (await db.step("commit_report", { ...flow, outcome: "done" }))!;
}

async function review(flow: Row, outcome: string, reason: string | null = null, delay: string | null = null, quality: string | null = null): Promise<Row> {
  await db.as(org.headA.caller, "SELECT review_assignment($1, $2, $3, $4, $5)", [flow.assignment_id, outcome, reason, delay, quality]);
  return (await db.step("commit_review", { ...flow, outcome }))!;
}

async function task(id: unknown): Promise<Row> {
  const [row] = await db.owner("SELECT * FROM assignments WHERE id = $1", [id]);
  return row!;
}

test("the first step opens a task once, for the person who wrote it, and tells the civil servant", async () => {
  const id = await assign(org.staffA1, "Soạn công văn trả lời Sở Tài chính");
  const start = (variables: Record<string, unknown>) => db.step("begin_flow", variables);
  assert.deepEqual(await start({ assignment_id: id }), { valid: false, is_request: false });
  assert.deepEqual(await start({ assignment_id: id, request_id: 1, initiator: org.headA.caller.sub }), { valid: false, is_request: false });
  assert.deepEqual(await start({ assignment_id: id, initiator: org.staffA1.caller.sub }), { valid: false, is_request: false });
  const flow = await start({ assignment_id: id, initiator: org.headA.caller.sub });
  assert.deepEqual(flow, {
    valid: true,
    is_request: false,
    assignment_id: id,
    assignee: org.staffA1.caller.sub,
    reviewer: org.headA.caller.sub,
    due: "2026-11-20T16:59:59Z",
    remind_at: "2026-11-19T01:00:00Z",
    overdue_at: "2026-11-21T01:00:00Z",
  });
  assert.deepEqual(await start({ assignment_id: id, initiator: org.headA.caller.sub }), { valid: false, is_request: false });
  const opened = await task(id);
  assert.deepEqual([opened.stage, opened.reviewer_id, opened.opened_at !== null], ["open", org.headA.id, true]);
  const notes = await db.superuser("SELECT recipient, title, body, link FROM core.notifications WHERE dedup_key = $1", [`assignment:${id}:open`]);
  assert.deepEqual(notes, [{ recipient: org.staffA1.caller.sub, title: `Công việc số ${id} mới được giao, hạn 20/11/2026`, body: null, link: `/apps/kpi/tasks/${id}` }]);
  const [mail] = await db.superuser("SELECT address, body FROM core.deliveries WHERE channel = 'email' AND dedup_key = $1", [`assignment:${id}:open`]);
  assert.equal(mail!.address, "chuyen.vien.a1@example.com");
  assert.match(String(mail!.body), /Trưởng phòng A giao công việc "Soạn công văn trả lời Sở Tài chính": 2 Văn bản, hạn 20\/11\/2026/);
  const channels = await db.superuser("SELECT channel, data FROM core.outbox WHERE data ->> 'assignment' = $1 ORDER BY channel", [String(id)]);
  assert.deepEqual(
    channels.map((row) => row.channel),
    [`user:kpi.${org.headA.caller.sub}`, `user:kpi.${org.staffA1.caller.sub}`],
  );
});

test("completing a step without a saved draft sends the process back and changes nothing", async () => {
  const flow = await open(org.staffA1, "Báo cáo tình hình tháng");
  const before = await task(flow.assignment_id);
  assert.deepEqual(await db.step("commit_report", { ...flow, outcome: "done" }), { has_draft: false, unable: false });
  await db.as(org.staffA1.caller, "SELECT report_unable($1, $2)", [flow.assignment_id, LONG]);
  assert.deepEqual(await db.step("commit_report", { ...flow, outcome: "done" }), { has_draft: false, unable: false });
  assert.deepEqual(await task(flow.assignment_id), before);
  const submitted = await report(org.staffA1, flow);
  assert.deepEqual(submitted, { has_draft: true, unable: false });
  assert.deepEqual(await db.step("commit_review", { ...flow, outcome: "approve" }), { has_draft: false, approved: false });
  assert.equal((await task(flow.assignment_id)).stage, "submitted");
});

test("a rework costs a quarter of the quality, and the completion date is the day of the approved report", async () => {
  const flow = await open(org.staffA1, "Dự thảo kế hoạch năm");
  await report(org.staffA1, flow);
  const [reported] = await db.owner(
    "SELECT stage, completed_quantity::float AS done, approved_at, completed_on = current_date AS today FROM assignments WHERE id = $1",
    [flow.assignment_id],
  );
  assert.deepEqual(reported, { stage: "submitted", done: 2, approved_at: null, today: true });
  assert.deepEqual(await review(flow, "rework", LONG), { has_draft: true, approved: false });
  const reworked = await task(flow.assignment_id);
  assert.deepEqual([reworked.stage, reworked.rework_count], ["open", 1]);
  await report(org.staffA1, flow);
  assert.deepEqual(await review(flow, "approve", "Đạt yêu cầu"), { has_draft: true, approved: true });
  const approved = await task(flow.assignment_id);
  assert.deepEqual([approved.stage, approved.approved_by, approved.rework_count], ["approved", org.headA.id, 1]);
  const [score] = await db.owner("SELECT completed::float, quality::float FROM assignment_scores WHERE id = $1", [flow.assignment_id]);
  assert.deepEqual(score, { completed: 2, quality: 1.5 });
  const actions = await db.owner(
    "SELECT kind, outcome FROM work_actions WHERE assignment_id = $1 AND committed_at IS NOT NULL ORDER BY id",
    [flow.assignment_id],
  );
  assert.deepEqual(
    actions.map((row) => `${row.kind}:${row.outcome ?? ""}`),
    ["report:", "review:rework", "report:", "review:approve"],
  );
});

test("a report two days late costs half of the schedule part unless the reviewer confirms an objective reason", async () => {
  const [month] = await db.owner(
    `SELECT CASE WHEN extract(month FROM day) = 12 AND extract(day FROM day) > 15 THEN extract(year FROM day)::int + 1 ELSE extract(year FROM day)::int END AS year,
        CASE WHEN extract(month FROM day) = 12 AND extract(day FROM day) > 15 THEN 1 ELSE extract(month FROM day)::int END AS number,
        day::text AS due
     FROM (SELECT current_date - 2 AS day) AS late`,
  );
  const [existing] = await db.owner("SELECT id FROM periods WHERE kind = 'month' AND year = $1 AND number = $2", [month!.year, month!.number]);
  const current = existing ? Number(existing.id) : await period(db, Number(month!.number), Number(month!.year));
  const late = await open(org.staffA2, "Tổng hợp số liệu quý", String(month!.due), current);
  await db.as(org.staffA2.caller, "SELECT report_assignment($1, 2, $2::uuid[])", [late.assignment_id, [await upload(org.staffA2, org.headA)]]);
  await db.step("commit_report", { ...late, outcome: "done" });
  await review(late, "approve");
  const excused = await open(org.staffA2, "Tổng hợp số liệu tháng", String(month!.due), current);
  await db.as(org.staffA2.caller, "SELECT report_assignment($1, 2, $2::uuid[])", [excused.assignment_id, [await upload(org.staffA2, org.headA)]]);
  await db.step("commit_report", { ...excused, outcome: "done" });
  await review(excused, "approve", null, LONG);
  const scores = await db.owner("SELECT late_days, completed::float, on_time::float FROM assignment_scores WHERE id IN ($1, $2) ORDER BY id", [
    late.assignment_id,
    excused.assignment_id,
  ]);
  assert.deepEqual(scores, [
    { late_days: 2, completed: 2, on_time: 1 },
    { late_days: 0, completed: 2, on_time: 2 },
  ]);
  const [row] = await db.owner("SELECT delay_excuse, delay_excused_by FROM assignments WHERE id = $1", [excused.assignment_id]);
  assert.deepEqual(row, { delay_excuse: LONG, delay_excused_by: org.headA.id });
});

test("a task that cannot be done moves to another person and still counts in the first person's total", async () => {
  const flow = await open(org.staffA1, "Kiểm tra hồ sơ đề tài");
  await db.as(org.staffA1.caller, "SELECT report_unable($1, $2)", [flow.assignment_id, LONG]);
  assert.deepEqual(await db.step("commit_report", { ...flow, outcome: "unable" }), { has_draft: true, unable: true });
  assert.equal((await task(flow.assignment_id)).stage, "unable");
  await db.as(org.headA.caller, "SELECT handle_unable($1, 'transfer', NULL, $2)", [flow.assignment_id, org.staffA2.id]);
  const handled = await db.step("commit_handling", { ...flow, outcome: "transfer" });
  assert.equal(handled!.transferred, true);
  const fresh = await task(handled!.new_assignment_id);
  assert.deepEqual(
    [fresh.official_id, fresh.kind, String(fresh.transferred_from), fresh.stage, fresh.assigned_by],
    [org.staffA2.id, "extra", String(flow.assignment_id), "draft", org.headA.id],
  );
  const child = await db.step("begin_flow", { assignment_id: handled!.new_assignment_id, initiator: flow.reviewer });
  assert.deepEqual([child!.valid, child!.assignee], [true, org.staffA2.caller.sub]);
  const scores = await db.owner("SELECT official_id, assigned::float, completed::float FROM assignment_scores WHERE id IN ($1, $2) ORDER BY id", [
    flow.assignment_id,
    handled!.new_assignment_id,
  ]);
  assert.deepEqual(scores, [
    { official_id: org.staffA1.id, assigned: 2, completed: 0 },
    { official_id: org.staffA2.id, assigned: 0, completed: 0 },
  ]);

  const kept = await open(org.staffA1, "Rà soát danh mục hồ sơ");
  await db.as(org.staffA1.caller, "SELECT report_unable($1, $2)", [kept.assignment_id, LONG]);
  await db.step("commit_report", { ...kept, outcome: "unable" });
  await db.as(org.headA.caller, "SELECT handle_unable($1, 'keep', $2)", [kept.assignment_id, LONG]);
  assert.deepEqual(await db.step("commit_handling", { ...kept, outcome: "keep" }), { has_draft: true, transferred: false });
  assert.equal((await task(kept.assignment_id)).stage, "open");
});

test("a self-registered task enters the score sheet only after the reviewer accepts it", async () => {
  const insert = `INSERT INTO work_requests (period_id, official_id, title, output, coefficient, quantity, due_on, reason)
    VALUES ($1, $2, $3, 'Báo cáo', 2, 1, '2026-11-25', $4) RETURNING id`;
  const [request] = await db.as(org.staffB1.caller, insert, [november, org.staffB1.id, "Tổng hợp góp ý dự thảo luật", LONG]);
  assert.deepEqual(await db.step("begin_flow", { request_id: Number(request!.id), initiator: org.headB.caller.sub }), {
    valid: false,
    is_request: true,
  });
  const flow = await db.step("begin_flow", { request_id: Number(request!.id), initiator: org.staffB1.caller.sub });
  assert.deepEqual(flow, { valid: true, is_request: true, reviewer: org.headB.caller.sub });
  const variables = { ...flow, request_id: Number(request!.id), initiator: org.staffB1.caller.sub };
  const before = await db.owner("SELECT count(*)::int AS n FROM assignment_scores WHERE official_id = $1", [org.staffB1.id]);
  assert.deepEqual(await db.step("commit_request", { ...variables, outcome: "accept" }), { has_draft: false, accepted: false });
  await db.as(org.headB.caller, "SELECT decide_request($1, 'accept')", [request!.id]);
  const accepted = await db.step("commit_request", { ...variables, outcome: "accept" });
  assert.equal(accepted!.accepted, true);
  assert.equal(accepted!.assignee, org.staffB1.caller.sub);
  const created = await task(accepted!.assignment_id);
  assert.deepEqual([created.kind, created.basis, created.stage, created.official_id], ["adhoc", "outside", "open", org.staffB1.id]);
  const after = await db.owner("SELECT count(*)::int AS n FROM assignment_scores WHERE official_id = $1", [org.staffB1.id]);
  assert.equal(after[0]!.n, Number(before[0]!.n) + 1);
  const [state] = await db.owner("SELECT status, assignment_id FROM work_requests WHERE id = $1", [request!.id]);
  assert.deepEqual(state, { status: "accepted", assignment_id: String(accepted!.assignment_id) });

  const [other] = await db.as(org.staffB1.caller, insert, [november, org.staffB1.id, "Viết bài cho bản tin", LONG]);
  const second = await db.step("begin_flow", { request_id: Number(other!.id), initiator: org.staffB1.caller.sub });
  await db.as(org.headB.caller, "SELECT decide_request($1, 'reject', $2)", [other!.id, LONG]);
  assert.deepEqual(await db.step("commit_request", { ...second, request_id: Number(other!.id), outcome: "reject" }), {
    has_draft: true,
    accepted: false,
  });
  const [rejected] = await db.owner("SELECT status, assignment_id FROM work_requests WHERE id = $1", [other!.id]);
  assert.deepEqual(rejected, { status: "rejected", assignment_id: null });
});

test("reminders tell the assignee before the due date, overdue notices tell both, and late timers stay in the app", async () => {
  const flow = await open(org.staffA1, "Lập danh sách hồ sơ lưu trữ");
  await db.step("remind_assignment", { ...flow, remind_at: "2000-01-01T01:00:00Z" });
  assert.deepEqual(await db.superuser("SELECT 1 FROM core.notifications WHERE dedup_key = $1", [`assignment:${flow.assignment_id}:remind`]), []);
  const [now] = await db.owner("SELECT to_char((now() + interval '1 minute') AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"') AS moment");
  await db.step("remind_assignment", { ...flow, remind_at: now!.moment });
  await db.step("report_overdue", { ...flow, overdue_at: "2026-11-21T01:00:00Z" });
  const notes = await db.superuser("SELECT dedup_key, recipient FROM core.notifications WHERE dedup_key LIKE $1 ORDER BY dedup_key, recipient", [
    `assignment:${flow.assignment_id}:%`,
  ]);
  assert.deepEqual(
    notes.map((row) => `${String(row.dedup_key).split(":")[2]}:${row.recipient}`),
    ["open:u-staffA1", "overdue:u-headA", "overdue:u-staffA1", "remind:u-staffA1"],
  );
  const telegram = await db.superuser("SELECT dedup_key FROM core.deliveries WHERE channel = 'telegram' AND dedup_key LIKE $1 ORDER BY dedup_key", [
    `assignment:${flow.assignment_id}:%`,
  ]);
  assert.deepEqual(
    telegram.map((row) => String(row.dedup_key).split(":")[2]),
    ["open", "remind"],
  );
});

test("timers planned before the workflow started, as in sample data, stay in the app", async () => {
  const [times] = await db.owner(
    `SELECT to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS now,
        to_char((now() - interval '10 minutes') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS before`,
  );
  const sent = async (title: string, started: boolean): Promise<string[]> => {
    const flow = await open(org.staffA1, title);
    await db.flow("UPDATE assignments SET opened_at = now() - interval '1 day' WHERE id = $1", [flow.assignment_id]);
    const variables = { ...flow, remind_at: times!.before, overdue_at: times!.before, ...(started ? { started_at: times!.now } : {}) };
    await db.step("remind_assignment", variables);
    await db.step("report_overdue", variables);
    const notes = await db.superuser("SELECT 1 FROM core.notifications WHERE dedup_key ~ $1", [`^assignment:${flow.assignment_id}:(remind|overdue)$`]);
    assert.equal(notes.length, 3);
    const rows = await db.superuser("SELECT dedup_key FROM core.deliveries WHERE channel = 'telegram' AND dedup_key ~ $1 ORDER BY dedup_key", [
      `^assignment:${flow.assignment_id}:(remind|overdue)$`,
    ]);
    return rows.map((row) => String(row.dedup_key).split(":")[2]!);
  };
  assert.deepEqual(await sent("Rà soát danh sách đề tài cấp cơ sở", true), []);
  assert.deepEqual(await sent("Cập nhật danh sách tổ chức khoa học và công nghệ", false), ["overdue", "remind"]);
  const [variables] = await db.owner("SELECT timer_variables('2026-11-20') AS value");
  assert.deepEqual(variables!.value, { due: "2026-11-20T16:59:59Z", remind_at: "2026-11-19T01:00:00Z", overdue_at: "2026-11-21T01:00:00Z" });
});

test("telegram messages never carry a name, a task title, a score or a comment", async () => {
  const people = await db.owner("SELECT full_name FROM officials");
  const titles = await db.owner("SELECT title FROM assignments UNION SELECT title FROM work_requests");
  const reasons = await db.owner("SELECT reason FROM work_actions WHERE reason IS NOT NULL UNION SELECT note FROM work_actions WHERE note IS NOT NULL");
  const messages = await db.superuser("SELECT title, body FROM core.deliveries WHERE channel = 'telegram'");
  assert.ok(messages.length >= 8, `chỉ có ${messages.length} tin Telegram`);
  const words = [...people, ...titles, ...reasons].map((row) => String(Object.values(row)[0]));
  for (const message of messages) {
    assert.equal(message.body, null);
    assert.match(String(message.title), /^(Công việc|Đề xuất công việc phát sinh) số \d+ /);
    for (const word of words) {
      assert.ok(!String(message.title).includes(word), `${message.title} chứa ${word}`);
    }
  }
});

test("only the workflow role runs the steps", async () => {
  await assert.rejects(db.as(org.headA.caller, "SELECT commit_review('{}'::jsonb)"), /permission denied/);
  const rows = await db.superuser(
    `SELECT p.proname AS name FROM pg_proc AS p JOIN pg_namespace AS n ON n.oid = p.pronamespace
     WHERE n.nspname = 'kpi' AND has_function_privilege('workflow', p.oid, 'EXECUTE') ORDER BY p.proname`,
  );
  assert.deepEqual(
    rows.map((row) => row.name),
    [
      "begin_appeal",
      "begin_flow",
      "commit_handling",
      "commit_report",
      "commit_request",
      "commit_review",
      "remind_assignment",
      "report_appeal_overdue",
      "report_overdue",
    ],
  );
});
