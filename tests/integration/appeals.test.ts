// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { api, core, fileHash, notices, rpc, type Session, sessions, storeForm } from "./support/flow.ts";
import { APP, eventually, KeycloakAdmin, operaton, psql } from "./support/stack.ts";

const NAMES = ["tbnam", "cmtri", "lqthinh", "nhphuc", "ltpthao"];
const CONTENT = "Đề nghị xem xét lại điểm tiến độ vì hai báo cáo chậm do chờ số liệu của đơn vị phối hợp.";
const ANSWER = "Đã kiểm tra hồ sơ, hai báo cáo chậm do chờ số liệu của đơn vị phối hợp nên điều chỉnh điểm kết quả của tháng.";

const admin = new KeycloakAdmin();
let people = new Map<string, Session>();
let month = 0;
let appeal = 0;
let timer = "";

function who(name: string): Session {
  return people.get(name)!;
}

before(async () => {
  people = await sessions(admin, NAMES);
  month = Number(
    psql(
      `SELECT results.period_id FROM kpi.current_results AS results JOIN kpi.periods ON periods.id = results.period_id
       WHERE results.official_id = ${who("tbnam").official} AND periods.status = 'closed' AND results.result_points < 68
         AND NOT EXISTS (SELECT FROM kpi.appeals WHERE appeals.official_id = results.official_id AND appeals.period_id = results.period_id)
       ORDER BY periods.due_to DESC LIMIT 1`,
    ),
  );
  assert.ok(month > 0);
});

test("an appeal about a closed month takes the server date, goes to the evaluator and waits on a timer until the deadline", async () => {
  const staff = who("tbnam");
  const created = await api(staff, "POST", "appeals", { official_id: staff.official, period_id: month, content: CONTENT, received_on: "2026-01-02" });
  assert.equal(created.status, 201, created.body);
  appeal = Number((created.json() as { id: number }[])[0]!.id);
  const started = await core(staff, "POST", `processes/${APP}.appeal/start`, { variables: { appeal_id: appeal } });
  assert.equal(started.status, 201, started.body);
  await eventually(async () => (psql(`SELECT (opened_at IS NOT NULL)::text FROM kpi.appeals WHERE id = ${appeal}`) === "true" ? true : undefined), `kiến nghị số ${appeal} được gửi`);
  assert.equal(
    psql(`SELECT (received_on = current_date AND due_on = kpi.add_working_days(current_date, 7))::text FROM kpi.appeals WHERE id = ${appeal}`),
    "true",
  );
  assert.equal(notices(who("cmtri"), `appeal:${appeal}:open`), 1);
  assert.equal(
    psql(`SELECT count(*) FROM core.deliveries WHERE app = 'kpi' AND channel = 'telegram' AND title LIKE 'Kiến nghị số ${appeal} chờ giải quyết, hạn %'`),
    "1",
  );
  const [instance] = operaton("POST", "process-instance", {
    processDefinitionKey: `${APP}.appeal`,
    variables: [{ name: "appeal_id", operator: "eq", value: appeal }],
  }) as { id: string }[];
  const [job] = operaton("GET", `job?processInstanceId=${instance!.id}`) as { id: string; dueDate: string }[];
  const due = Number(psql(`SELECT extract(epoch FROM (due_on + 1)::timestamptz + interval '8 hours')::bigint FROM kpi.appeals WHERE id = ${appeal}`));
  assert.equal(Date.parse(job!.dueDate.replace(/([+-]\d{2})(\d{2})$/, "$1:$2")) / 1000, due);
  timer = job!.id;
});

test("an appeal still open at the deadline is reported to its resolver and to the leader above them", async () => {
  assert.ok(timer !== "");
  operaton("POST", `job/${timer}/execute`);
  await eventually(
    async () => (notices(who("cmtri"), `appeal:${appeal}:overdue`) === 1 && notices(who("lqthinh"), `appeal:${appeal}:overdue`) === 1 ? true : undefined),
    `thông báo kiến nghị số ${appeal} quá hạn`,
  );
});

test("only the evaluator resolves the appeal, and an accepted appeal adds a second version while the first one stays", async () => {
  const staff = who("tbnam");
  const head = who("cmtri");
  const where = `period_id = ${month} AND official_id = ${staff.official}`;
  const original = psql(`SELECT total FROM kpi.period_results WHERE ${where}`);
  const [general, result] = psql(`SELECT general_points || '|' || result_points FROM kpi.current_results WHERE ${where}`).split("|").map(Number);
  const decision = { appeal, accepted: true, response: ANSWER, general_points: general, result_points: result! + 2 };
  await rpc(who("nhphuc"), "decide_appeal", decision, 404);
  const leader = await rpc(who("lqthinh"), "decide_appeal", decision, 403);
  assert.match(leader.body, /Chỉ Cao Minh Trí giải quyết được kiến nghị này/);
  const short = await rpc(head, "decide_appeal", { ...decision, response: "Đồng ý điều chỉnh" }, 400);
  assert.match(short.body, /ít nhất 50 ký tự/);
  await rpc(head, "decide_appeal", decision);
  await rpc(head, "decide_appeal", decision, 409);
  assert.equal(psql(`SELECT total FROM kpi.period_results WHERE ${where}`), original);
  const filter = `period_id=eq.${month}&official_id=eq.${staff.official}`;
  const [revision] = (await api(staff, "GET", `result_revisions?${filter}`)).json() as {
    version: number;
    appeal_id: number;
    decided_by: number;
    reason: string;
    result_points: number;
    total: number;
  }[];
  assert.deepEqual(
    [revision!.version, revision!.appeal_id, revision!.decided_by, revision!.reason, Number(revision!.result_points)],
    [2, appeal, head.official, ANSWER, result! + 2],
  );
  const [current] = (await api(staff, "GET", `current_results?${filter}`)).json() as { version: number; total: number }[];
  assert.deepEqual([current!.version, Number(current!.total)], [2, Number(revision!.total)]);
  assert.notEqual(Number(current!.total), Number(original));
  assert.equal(notices(staff, `appeal:${appeal}:decided`), 1);
});

test("the resolver prints Form 01 of the new version, its hash is in the audit log and only the people it is shared with open it", async () => {
  const staff = who("tbnam");
  const head = who("cmtri");
  const data = (await rpc(head, "monthly_document", { period: month, official: staff.official })).json() as { version: number; share_with: string[] };
  assert.equal(data.version, 2);
  const file = await storeForm(head, `phieu-${staff.official}-ban-2.pdf`, data.share_with);
  const document = Number((await rpc(head, "record_monthly_document", { period: month, official: staff.official, result_version: 2, file })).json());
  await rpc(head, "record_monthly_document", { period: month, official: staff.official, result_version: 2, file }, 409);
  const stored = psql(`SELECT sha256 FROM kpi.result_documents WHERE id = ${document}`);
  assert.equal(psql(`SELECT sha256 FROM core.files WHERE id = '${file}'`), stored);
  assert.equal(
    psql(`SELECT new_row ->> 'sha256' FROM core.audit_log WHERE table_schema = 'kpi' AND table_name = 'result_documents' AND new_row ->> 'file_id' = '${file}'`),
    stored,
  );
  assert.equal(await fileHash(staff, file), stored);
  assert.equal((await core(who("ltpthao"), "POST", `files/${file}/download-url`)).status, 404);
});
