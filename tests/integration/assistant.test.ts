// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { DEFAULT_MODEL } from "../../web/src/agent/agent.ts";
import { checkProposal } from "../../web/src/agent/catalogDraft.ts";
import { type PeriodRow, readExecutor, RESOURCES } from "../../web/src/agent/tools.ts";
import { api, core, rpc, type Session, sessions } from "./support/flow.ts";
import { ENV, KeycloakAdmin } from "./support/stack.ts";

const NAMES = ["ltpthao", "cmtri", "dtttam", "lqthinh"];
const SETTINGS = "agent_settings?select=enabled,model";
const OWN_ROWS = ["assignments", "assignment_scores", "work_logs", "work_requests", "current_results", "general_scores"];
const CALL = {
  feature: "assistant",
  model: DEFAULT_MODEL,
  provider: "Fireworks",
  prompt_tokens: 900,
  completion_tokens: 120,
  cost: 0.0002,
  duration_ms: 1800,
  tools: ["diem_thang"],
  status: "ok",
  error: null,
};

const admin = new KeycloakAdmin();
let people = new Map<string, Session>();

function who(name: string): Session {
  return people.get(name)!;
}

function draft(level: number, task: string, scores: [number, number, number, number], rows: number[], standard = false) {
  const [difficulty, process, coordination, scope] = scores;
  return { task, detail: "Các bước chính", output: "Văn bản", level, difficulty, process, coordination, scope, is_standard: standard, rows };
}

before(async () => {
  people = await sessions(admin, NAMES);
});

test(
  "without a key the AI service answers 503 and the rest of the app keeps working",
  { skip: ENV.KPI_AI_KEY ? "file .env của máy này có khóa KPI_AI_KEY" : false },
  async () => {
    const staff = who("ltpthao");
    const key = await core(staff, "GET", "ext/kpi/ai/key");
    assert.equal(key.status, 503, key.body);
    assert.match(key.body, /KPI_AI_KEY/);
    const chat = await core(staff, "POST", "ext/kpi/ai/chat/completions", { model: DEFAULT_MODEL, messages: [{ role: "user", content: "Xin chào" }] });
    assert.equal(chat.status, 503, chat.body);
    assert.deepEqual((await api(staff, "GET", SETTINGS)).json(), [{ enabled: true, model: DEFAULT_MODEL }]);
    const tasks = await api(staff, "GET", "assignments?select=id&limit=1");
    assert.equal(tasks.status, 200, tasks.body);
  },
);

test("only personnel and leaders turn the agent off for the whole agency, and no free model is accepted", async () => {
  const off = { enabled: false, model: DEFAULT_MODEL };
  for (const name of ["ltpthao", "cmtri"]) {
    const refused = await api(who(name), "POST", "rpc/set_agent", off);
    assert.equal(refused.status, 403, refused.body);
  }
  await rpc(who("dtttam"), "set_agent", off);
  assert.deepEqual((await api(who("ltpthao"), "GET", SETTINGS)).json(), [off]);
  const free = await api(who("lqthinh"), "POST", "rpc/set_agent", { enabled: true, model: "meta-llama/llama-3.3-70b-instruct:free" });
  assert.equal(free.status, 400, free.body);
  assert.match(free.body, /miễn phí/);
  await rpc(who("lqthinh"), "set_agent", { enabled: true, model: DEFAULT_MODEL });
  assert.deepEqual((await api(who("ltpthao"), "GET", SETTINGS)).json(), [{ enabled: true, model: DEFAULT_MODEL }]);
});

test("each call to the AI service is logged for its caller, personnel and leaders see every call, and nobody edits the log", async () => {
  const id = Number((await rpc(who("ltpthao"), "record_agent_call", CALL)).json());
  const seen = async (name: string) => ((await api(who(name), "GET", `agent_calls?id=eq.${id}&select=caller_id`)).json() as { caller_id: number }[]).length;
  assert.equal(await seen("ltpthao"), 1);
  assert.equal(await seen("cmtri"), 0);
  assert.equal(await seen("dtttam"), 1);
  assert.equal(await seen("lqthinh"), 1);
  const changed = await api(who("dtttam"), "PATCH", `agent_calls?id=eq.${id}`, { cost: 0 });
  assert.equal(changed.status, 403, changed.body);
  const removed = await api(who("lqthinh"), "DELETE", `agent_calls?id=eq.${id}`);
  assert.equal(removed.status, 403, removed.body);
  const forged = await api(who("dtttam"), "POST", "agent_calls", { ...CALL, caller_id: who("ltpthao").official });
  assert.equal(forged.status, 403, forged.body);
});

test("the read tools of the assistant run on the real API and return only what the caller may see", async () => {
  const staff = who("ltpthao");
  const paths: string[] = [];
  const get = async (path: string) => {
    paths.push(path);
    const reply = await api(staff, "GET", path);
    assert.equal(reply.status, 200, `${path}: ${reply.body}`);
    return reply.json();
  };
  const periods = (await get("periods?select=id,kind,year,number,due_from,due_to,status&order=due_from")) as PeriodRow[];
  const execute = readExecutor({ me: staff.official, periods, get });
  const months = periods.filter((period) => period.kind === "month");
  const closed = months.filter((period) => period.status === "closed").at(-1)!;
  const current = months.filter((period) => period.status === "open").at(-1)!;
  for (const period of [closed, current]) {
    const score = (await execute("diem_thang", { nam: period.year, thang: period.number })) as Record<string, unknown>;
    assert.ok("total" in score, JSON.stringify(score));
    const lines = (await execute("bang_diem_cong_viec", { nam: period.year, thang: period.number })) as { official_id: number }[];
    assert.ok(lines.length > 0 && lines.every((line) => line.official_id === staff.official));
  }
  const catalog = (await execute("danh_muc_san_pham", { nam: closed.year })) as { san_pham: unknown[] };
  assert.ok(catalog.san_pham.length > 0);
  const read = new Map<string, Record<string, unknown>[]>();
  for (const table of Object.keys(RESOURCES)) {
    read.set(table, (await execute("truy_van", { bang: table, gioi_han: 50 })) as Record<string, unknown>[]);
  }
  for (const table of OWN_ROWS) {
    assert.ok(read.get(table)!.every((row) => row.official_id === staff.official), table);
  }
  assert.ok(["assignments", "assignment_scores", "current_results", "general_scores"].every((table) => read.get(table)!.length > 0));
  assert.ok(paths.every((path) => Object.keys(RESOURCES).some((table) => path.startsWith(`${table}?`)) || path.startsWith("rpc/period_scores?")));
});

test("a catalog proposal of the agent reaches a draft catalog only through personnel, with the usual checks, once", async () => {
  const hr = who("dtttam");
  const created = await api(hr, "POST", "catalogs", { year: 2029, name: "Danh mục sản phẩm năm 2029" });
  assert.equal(created.status, 201, created.body);
  const catalog = Number((created.json() as { id: number }[])[0]!.id);
  const content = checkProposal(
    {
      groups: [
        { level: 1, description: "Văn bản hành chính" },
        { level: 2, description: "Báo cáo chuyên môn" },
      ],
      products: [draft(2, "Báo cáo định kỳ hằng tháng", [10, 12, 9, 10], [1, 2]), draft(1, "Soạn thảo văn bản hành chính", [1, 2, 1, 1], [3], true)],
      note: "Xem lại dòng 3",
    },
    3,
  ).content;
  assert.ok(content);
  const proposal = { catalog, model: DEFAULT_MODEL, source_rows: 3, content };
  const refused = await api(who("ltpthao"), "POST", "rpc/save_catalog_proposal", proposal);
  assert.equal(refused.status, 403, refused.body);
  const saved = Number((await rpc(hr, "save_catalog_proposal", proposal)).json());
  assert.deepEqual((await api(who("ltpthao"), "GET", `agent_proposals?id=eq.${saved}`)).json(), []);
  assert.deepEqual((await api(who("lqthinh"), "GET", `agent_proposals?id=eq.${saved}`)).json(), []);
  assert.deepEqual((await api(hr, "GET", `catalog_products?catalog_id=eq.${catalog}`)).json(), []);
  const leader = await api(who("lqthinh"), "POST", "rpc/apply_catalog_proposal", { proposal: saved });
  assert.equal(leader.status, 403, leader.body);
  assert.equal(Number((await rpc(hr, "apply_catalog_proposal", { proposal: saved })).json()), 2);
  const products = (await api(hr, "GET", `catalog_products?catalog_id=eq.${catalog}&select=task,points,coefficient,is_standard&order=level`)).json() as {
    task: string;
    points: number;
    coefficient: number;
    is_standard: boolean;
  }[];
  assert.deepEqual(
    products.map((product) => [product.task, Number(product.points), Number(product.coefficient), product.is_standard]),
    [
      ["Soạn thảo văn bản hành chính", 5, 1, true],
      ["Báo cáo định kỳ hằng tháng", 41, 8.2, false],
    ],
  );
  const again = await api(hr, "POST", "rpc/apply_catalog_proposal", { proposal: saved });
  assert.equal(again.status, 409, again.body);
});
