// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { before, test } from "node:test";
import { Centrifuge } from "centrifuge";
import { APP, BASE, eventually, KeycloakAdmin, pairs, psql, read, refresh, type Reply, send, signIn, type Tokens } from "./support/stack.ts";

const NAMES = ["cmtri", "ltpthao", "tbnam", "nhphuc"];
const DUE = "2026-12-14";
const LONG = "Sản phẩm còn thiếu số liệu của hai doanh nghiệp, cần bổ sung trước khi trình lãnh đạo Sở";
const EXCUSE = "Lãnh đạo Sở đổi đề cương báo cáo sau khi phòng đã nộp bản đầu tiên đúng yêu cầu";
const EICAR = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";
const PDF = "%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n";

class Session {
  readonly name: string;
  readonly sub: string;
  readonly official: number;
  private tokens: Tokens;
  private issued = Date.now();

  constructor(name: string, tokens: Tokens, officials: Map<string, string>) {
    this.name = name;
    this.tokens = tokens;
    this.sub = (JSON.parse(Buffer.from(tokens.access.split(".")[1]!, "base64url").toString()) as { sub: string }).sub;
    this.official = Number(officials.get(this.sub));
  }

  get refreshToken(): string {
    return this.tokens.refresh;
  }

  async token(): Promise<string> {
    if (Date.now() - this.issued > 40_000) {
      const reply = await refresh(this.tokens.refresh);
      assert.equal(reply.status, 200, reply.body);
      const body = reply.json() as { access_token: string; refresh_token: string };
      this.tokens = { access: body.access_token, refresh: body.refresh_token };
      this.issued = Date.now();
    }
    return this.tokens.access;
  }
}

const admin = new KeycloakAdmin();
const people = new Map<string, Session>();
let period = 0;
let product = 0;

function who(name: string): Session {
  return people.get(name)!;
}

async function api(user: Session, method: string, path: string, json?: unknown): Promise<Reply> {
  return read(
    await send(method, `${BASE}/apps/${APP}/api/${path}`, { token: await user.token(), json, headers: { Prefer: "return=representation" } }),
  );
}

async function core(user: Session, method: string, path: string, json?: unknown): Promise<Reply> {
  return read(await send(method, `${BASE}/core/${path}`, { token: await user.token(), json }));
}

async function assign(head: Session, staff: Session, title: string, due = DUE): Promise<number> {
  const reply = await api(head, "POST", "assignments", { period_id: period, official_id: staff.official, product_id: product, title, quantity: 2, due_on: due });
  assert.equal(reply.status, 201, reply.body);
  const id = Number((reply.json() as { id: number }[])[0]!.id);
  const started = await core(head, "POST", `processes/${APP}.assignment/start`, { variables: { assignment_id: id } });
  assert.equal(started.status, 201, started.body);
  return id;
}

async function task(user: Session, description: string, key: string, skip?: string): Promise<string> {
  return eventually(async () => {
    const reply = await core(user, "GET", "tasks?limit=200");
    assert.equal(reply.status, 200, reply.body);
    const found = (reply.json() as { id: string; description: string; task_key: string }[]).find(
      (item) => item.description === description && item.task_key === key && item.id !== skip,
    );
    return found?.id;
  }, `việc ${key} của ${description} cho ${user.name}`);
}

async function complete(user: Session, id: string, outcome: string): Promise<void> {
  const reply = await core(user, "POST", `tasks/${id}/complete`, { variables: { outcome } });
  assert.equal(reply.status, 204, reply.body);
}

function stage(id: number): string {
  return psql(`SELECT stage FROM kpi.assignments WHERE id = ${id}`);
}

async function reaches(id: number, wanted: string): Promise<void> {
  await eventually(async () => (stage(id) === wanted ? true : undefined), `việc số ${id} ở bước ${wanted}`);
}

async function rpc(user: Session, name: string, json: Record<string, unknown>, status = 200): Promise<Reply> {
  const reply = await api(user, "POST", `rpc/${name}`, json);
  assert.equal(reply.status, status, reply.body);
  return reply;
}

async function upload(owner: Session, name: string, type: string, content: string, wanted: string): Promise<string> {
  const bytes = Buffer.from(content);
  const declared = await core(owner, "POST", "files", { name, type, size: bytes.length });
  assert.equal(declared.status, 201, declared.body);
  const { id, upload_url: url } = declared.json() as { id: string; upload_url: string };
  const sent = await read(
    await send("PUT", new URL(url, BASE).toString(), { token: await owner.token(), body: bytes, headers: { "Content-Type": type } }),
  );
  assert.ok(sent.status < 300, sent.body);
  const status = await eventually(
    async () => {
      const reply = await core(owner, "GET", `files/${id}`);
      const value = (reply.json() as { status: string }).status;
      return ["clean", "infected"].includes(value) ? value : undefined;
    },
    `kết quả quét file ${name}`,
    180,
  );
  assert.equal(status, wanted);
  return id;
}

async function share(owner: Session, file: string, reviewer: Session): Promise<void> {
  const reply = await core(owner, "PUT", `files/${file}/shares/users/${reviewer.sub}`);
  assert.equal(reply.status, 201, reply.body);
}

async function submit(staff: Session, id: number, file: string): Promise<void> {
  const work = await task(staff, `Công việc số ${id}`, "work");
  await rpc(staff, "report_assignment", { task: id, done: 2, file_ids: [file] });
  await complete(staff, work, "done");
  await reaches(id, "submitted");
}

async function review(head: Session, id: number, outcome: string, extra: Record<string, unknown> = {}): Promise<void> {
  const step = await task(head, `Công việc số ${id}`, "review");
  await rpc(head, "review_assignment", { task: id, outcome, ...extra });
  await complete(head, step, outcome);
  await reaches(id, outcome === "approve" ? "approved" : "open");
}

function close(actual: number, expected: number): void {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} khác ${expected}`);
}

function score(id: number): { completed: number; quality: number; onTime: number } {
  const [completed, quality, onTime] = psql(`SELECT completed, quality, on_time FROM kpi.assignment_scores WHERE id = ${id}`).split("|").map(Number);
  return { completed: completed!, quality: quality!, onTime: onTime! };
}

before(async () => {
  const officials = pairs("SELECT user_id || '=' || id FROM kpi.officials");
  for (const name of NAMES) {
    const id = await admin.userId(name);
    const password = `${randomBytes(12).toString("base64url")}aA1!`;
    const reset = await admin.call("PUT", `/users/${id}/reset-password`, { type: "password", value: password, temporary: false });
    assert.equal(reset.status, 204, reset.body);
    people.set(name, new Session(name, await signIn(name, password), officials));
  }
  period = Number(psql("SELECT id FROM kpi.periods WHERE kind = 'month' AND year = 2026 AND number = 12 AND status = 'open'"));
  product = Number(
    psql(
      `SELECT products.id FROM kpi.products JOIN kpi.catalogs ON catalogs.id = products.catalog_id
       WHERE catalogs.year = 2026 AND catalogs.status = 'approved' AND products.needs_file ORDER BY products.id LIMIT 1`,
    ),
  );
  assert.ok(period > 0 && product > 0);
});

test("a new task reaches the civil servant within two seconds of being assigned", async () => {
  const staff = who("ltpthao");
  const channel = `user:${APP}.${staff.sub}`;
  const client = new Centrifuge(`${BASE.replace(/^http/, "ws")}/realtime/connection/websocket`, { getToken: () => staff.token() });
  const subscription = client.newSubscription(channel, {
    getToken: async () => ((await core(staff, "POST", "realtime/token", { channel })).json() as { token: string }).token,
  });
  const arrivals = new Map<number, number>();
  subscription.on("publication", (context) => {
    const id = (context.data as { assignment?: number }).assignment;
    if (id !== undefined && !arrivals.has(id)) {
      arrivals.set(id, Date.now());
    }
  });
  try {
    await new Promise<void>((resolve) => {
      subscription.on("subscribed", () => resolve());
      subscription.subscribe();
      client.connect();
    });
    const started = Date.now();
    const id = await assign(who("cmtri"), staff, "Tổng hợp báo cáo đổi mới công nghệ của doanh nghiệp");
    const arrived = await eventually(async () => arrivals.get(id), "tin việc mới trên kênh của công chức", 10);
    assert.ok(arrived - started < 2000, `việc hiện sau ${arrived - started} ms`);
    assert.equal(stage(id), "open");
    await task(staff, `Công việc số ${id}`, "work");
  } finally {
    client.disconnect();
  }
});

test("a report needs a clean file of the assignee, and the head of another department gets 404", async () => {
  const head = who("cmtri");
  const staff = who("ltpthao");
  const other = who("nhphuc");
  const id = await assign(head, staff, "Báo cáo kết quả kiểm tra công nghệ quý IV");
  await task(staff, `Công việc số ${id}`, "work");
  await rpc(staff, "report_assignment", { task: id, done: 2, file_ids: [] }, 400);
  const infected = await upload(staff, "eicar.txt", "text/plain", EICAR, "infected");
  const blocked = await rpc(staff, "report_assignment", { task: id, done: 2, file_ids: [infected] }, 400);
  assert.match(blocked.body, /có mã độc/);
  const clean = await upload(staff, "bao-cao-kiem-tra.pdf", "application/pdf", PDF, "clean");
  await share(staff, clean, head);
  assert.equal((await core(other, "GET", `files/${clean}`)).status, 404);
  assert.equal((await core(other, "POST", `files/${clean}/download-url`)).status, 404);
  assert.equal((await core(head, "POST", `files/${clean}/download-url`)).status, 200);
  await submit(staff, id, clean);
  await rpc(other, "review_assignment", { task: id, outcome: "approve" }, 404);
  await review(head, id, "approve");
  const result = score(id);
  assert.ok(result.completed > 0);
  close(result.quality, result.completed);
});

test("a daily work log takes the date of the server and only the people above the civil servant see it", async () => {
  const head = who("cmtri");
  const staff = who("ltpthao");
  const other = who("nhphuc");
  const id = await assign(head, staff, "Tổng hợp số liệu doanh nghiệp khoa học và công nghệ");
  await reaches(id, "open");
  const written = await api(staff, "POST", "work_logs", {
    assignment_id: id,
    hours: 3.5,
    content: "Gọi điện xác minh số liệu của năm doanh nghiệp",
    logged_on: "2026-01-02",
  });
  assert.equal(written.status, 201, written.body);
  const [entry] = written.json() as { logged_on: string; official_id: number }[];
  assert.equal(entry!.logged_on, psql("SELECT current_date::text"));
  assert.equal(entry!.official_id, staff.official);
  const logs = async (user: Session) => (await api(user, "GET", `work_logs?assignment_id=eq.${id}`)).json() as unknown[];
  assert.equal((await logs(head)).length, 1);
  assert.deepEqual(await logs(other), []);
  const refused = await api(head, "POST", "work_logs", { assignment_id: id, hours: 1, content: "Ghi hộ người được giao" });
  assert.equal(refused.status, 404, refused.body);
});

test("a rework costs a quarter of the quality part unless the reviewer confirms an objective reason", async () => {
  const head = who("cmtri");
  const staff = who("tbnam");
  const plain = await assign(head, staff, "Dự thảo kế hoạch ứng dụng công nghệ năm 2027");
  const excused = await assign(head, staff, "Dự thảo quy chế quản lý đề tài khoa học");
  const file = await upload(staff, "du-thao.pdf", "application/pdf", PDF, "clean");
  await share(staff, file, head);
  for (const id of [plain, excused]) {
    await submit(staff, id, file);
    const short = await rpc(head, "review_assignment", { task: id, outcome: "rework", reason: "Sửa lại" }, 400);
    assert.match(short.body, /ít nhất 50 ký tự/);
    await review(head, id, "rework", { reason: LONG });
    await submit(staff, id, file);
  }
  await review(head, plain, "approve");
  await review(head, excused, "approve", { quality_excuse: EXCUSE });
  const reworked = score(plain);
  close(reworked.quality, reworked.completed * 0.75);
  const kept = score(excused);
  close(kept.quality, kept.completed);
});

test("a report two days late costs half of the schedule part", async (t) => {
  const due = psql("SELECT (current_date - 2)::text");
  const [span, status] = psql(`SELECT id || '|' || status FROM kpi.periods WHERE kind = 'month' AND '${due}'::date BETWEEN due_from AND due_to`).split("|");
  if (status === "closed") {
    t.skip(`kỳ chứa ngày ${due} đã chốt trong integration test trước`);
    return;
  }
  const previous = period;
  period = span
    ? Number(span)
    : Number(
        psql(
          `WITH created AS (
             INSERT INTO kpi.periods (year, number)
             SELECT CASE WHEN extract(month FROM d) = 12 AND extract(day FROM d) > 15 THEN extract(year FROM d) + 1 ELSE extract(year FROM d) END,
                 CASE WHEN extract(month FROM d) = 12 AND extract(day FROM d) > 15 THEN 1 ELSE extract(month FROM d) END
             FROM (SELECT '${due}'::date AS d) AS late
             RETURNING id
           )
           SELECT id FROM created`,
        ),
      );
  try {
    const head = who("cmtri");
    const staff = who("ltpthao");
    const id = await assign(head, staff, "Báo cáo số liệu nộp chậm", due);
    const file = await upload(staff, "so-lieu.pdf", "application/pdf", PDF, "clean");
    await share(staff, file, head);
    await submit(staff, id, file);
    await review(head, id, "approve");
    const late = score(id);
    close(late.onTime, late.completed * 0.5);
  } finally {
    period = previous;
  }
});

test("completing a step in Operaton without a draft sends it back, and result columns cannot be patched", async () => {
  const head = who("cmtri");
  const staff = who("tbnam");
  const id = await assign(head, staff, "Rà soát hồ sơ chuyển giao công nghệ");
  const first = await task(staff, `Công việc số ${id}`, "work");
  const before = psql(`SELECT row_to_json(a)::text FROM kpi.assignments AS a WHERE id = ${id}`);
  await complete(staff, first, "done");
  await task(staff, `Công việc số ${id}`, "work", first);
  assert.equal(psql(`SELECT row_to_json(a)::text FROM kpi.assignments AS a WHERE id = ${id}`), before);
  const patched = await api(head, "PATCH", `assignments?id=eq.${id}`, {
    completed_quantity: 2,
    completed_on: "2026-12-01",
    approved_at: new Date().toISOString(),
    stage: "approved",
  });
  assert.equal(patched.status, 403, patched.body);
  assert.match(patched.body, /chỉ được ghi qua quy trình giao việc/);
  const refused = await api(staff, "PATCH", `assignments?id=eq.${id}`, { completed_on: "2026-12-01" });
  assert.equal(refused.status, 403, refused.body);
  assert.equal((refused.json() as { code: string }).code, "SGN03");
  assert.equal(stage(id), "open");
});

test("a task that cannot be done goes to another person and still counts for the first one", async () => {
  const head = who("cmtri");
  const staff = who("ltpthao");
  const next = who("tbnam");
  const id = await assign(head, staff, "Thẩm định hồ sơ đề nghị hỗ trợ đổi mới công nghệ");
  const work = await task(staff, `Công việc số ${id}`, "work");
  await rpc(staff, "report_unable", { task: id, reason: LONG });
  await complete(staff, work, "unable");
  await reaches(id, "unable");
  const handle = await task(head, `Công việc số ${id}`, "handle");
  await rpc(head, "handle_unable", { task: id, outcome: "transfer", new_official: next.official });
  await complete(head, handle, "transfer");
  await reaches(id, "transferred");
  const fresh = await eventually(async () => psql(`SELECT id FROM kpi.assignments WHERE transferred_from = ${id}`) || undefined, "việc mới sau khi chuyển");
  await task(next, `Công việc số ${fresh}`, "work");
  assert.equal(stage(Number(fresh)), "open");
  assert.equal(psql(`SELECT kind || '|' || assigned_by FROM kpi.assignments WHERE id = ${fresh}`), `extra|${head.official}`);
  assert.deepEqual(
    psql(`SELECT official_id || '|' || (assigned > 0) || '|' || completed FROM kpi.assignment_scores WHERE id IN (${id}, ${fresh}) ORDER BY id`).split("\n"),
    [`${staff.official}|true|0`, `${next.official}|false|0`],
  );
});

test("a self-registered task enters the score sheet only after the head accepts it", async () => {
  const head = who("cmtri");
  const staff = who("tbnam");
  const adhoc = () => Number(psql(`SELECT count(*) FROM kpi.assignment_scores WHERE official_id = ${staff.official} AND kind = 'adhoc'`));
  const counted = adhoc();
  const created = await api(staff, "POST", "work_requests", {
    period_id: period,
    official_id: staff.official,
    title: "Tổng hợp góp ý dự thảo luật chuyển giao công nghệ",
    output: "Báo cáo",
    coefficient: 2,
    quantity: 1,
    due_on: DUE,
    reason: LONG,
  });
  assert.equal(created.status, 201, created.body);
  const request = Number((created.json() as { id: number }[])[0]!.id);
  const started = await core(staff, "POST", `processes/${APP}.assignment/start`, { variables: { request_id: request } });
  assert.equal(started.status, 201, started.body);
  const decide = await task(head, `Đề xuất số ${request}`, "decide");
  assert.equal(adhoc(), counted);
  await rpc(head, "decide_request", { request, outcome: "accept" });
  await complete(head, decide, "accept");
  const assignment = await eventually(
    async () => psql(`SELECT assignment_id FROM kpi.work_requests WHERE id = ${request} AND status = 'accepted'`) || undefined,
    "đề xuất được chấp nhận",
  );
  await task(staff, `Công việc số ${assignment}`, "work");
  assert.equal(adhoc(), counted + 1);
});

test("telegram messages in the queue carry no name, task title, score or comment", () => {
  const messages = psql("SELECT title || '|' || coalesce(body, '') FROM core.deliveries WHERE app = 'kpi' AND channel = 'telegram'").split("\n");
  assert.ok(messages.length >= 8, messages.join("\n"));
  const words = [
    ...psql("SELECT full_name FROM kpi.officials").split("\n"),
    ...psql("SELECT title FROM kpi.assignments WHERE opened_at IS NOT NULL UNION SELECT title FROM kpi.work_requests").split("\n"),
    LONG,
    EXCUSE,
  ];
  for (const message of messages) {
    assert.match(message, /^(Công việc|Đề xuất công việc phát sinh) số \d+ [^|]*\|$/);
    for (const word of words) {
      assert.ok(!message.includes(word), `${message} chứa ${word}`);
    }
  }
});

test("a locked account is refused at the next token refresh", async () => {
  const staff = who("ltpthao");
  const id = await admin.userId(staff.name);
  assert.equal((await refresh(staff.refreshToken)).status, 200);
  const locked = await admin.call("PUT", `/users/${id}`, { enabled: false });
  assert.equal(locked.status, 204, locked.body);
  try {
    const refused = await refresh(staff.refreshToken);
    assert.equal(refused.status, 400, refused.body);
    assert.match(refused.body, /invalid_grant/);
  } finally {
    await admin.call("PUT", `/users/${id}`, { enabled: true });
  }
});
