// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { allowedModel, chatBody, DEFAULT_MODEL, nameMasker, PROVIDER, plainText, promptText, runAgent, type Step } from "../web/src/agent/agent.ts";
import { queryPath, READ_TOOLS, readExecutor, RESOURCES } from "../web/src/agent/tools.ts";

const PEOPLE = [
  { id: 7, full_name: "Lưu Thị Phương Thảo" },
  { id: 12, full_name: "Cao Minh Trí" },
];

const PERIODS = [
  { id: 30, kind: "month", year: 2026, number: 11, due_from: "2026-11-01", due_to: "2026-11-30", status: "closed" },
  { id: 31, kind: "month", year: 2026, number: 12, due_from: "2026-12-01", due_to: "2026-12-15", status: "open" },
];

function reply(message: Record<string, unknown>, usage = { prompt_tokens: 100, completion_tokens: 20, cost: 0.0001 }) {
  return { choices: [{ message }], usage, provider: "Fireworks" };
}

function call(id: string, name: string, args: unknown) {
  return { id, type: "function", function: { name, arguments: JSON.stringify(args) } };
}

test("every request keeps data away from providers that store or train on it, and no free model is allowed", () => {
  const body = chatBody(DEFAULT_MODEL, [{ role: "user", content: "Xin chào" }], READ_TOOLS, 500);
  assert.deepEqual(body.provider, { data_collection: "deny", zdr: true, require_parameters: true, sort: "throughput" });
  assert.deepEqual(body.reasoning, { enabled: false });
  assert.deepEqual(body.usage, { include: true });
  assert.ok(Object.isFrozen(PROVIDER));
  assert.equal(allowedModel("deepseek/deepseek-v4.1-flash-1017"), true);
  assert.equal(allowedModel("openai/gpt-oss-120b"), true);
  assert.equal(allowedModel("meta-llama/llama-3.3-70b-instruct:free"), false);
  assert.equal(allowedModel("~deepseek/deepseek-flash-latest"), false);
  assert.throws(() => chatBody("qwen/qwen3-14b:free", [], [], 100), /miễn phí/);
});

test("the default model is the one the database starts with", () => {
  const sql = readFileSync(new URL("../database/0030_agent.sql", import.meta.url), "utf8");
  assert.match(sql, new RegExp(`DEFAULT '${DEFAULT_MODEL.replace(/\./g, "\\.")}'`));
});

test("names of officials leave the browser only as codes and come back as names on screen", () => {
  const masker = nameMasker(PEOPLE);
  assert.equal(masker.mask("Cao Minh Trí giao việc cho Lưu Thị Phương Thảo"), "CC-12 giao việc cho CC-7");
  assert.equal(masker.unmask("CC-12 đã duyệt, CC-99 chưa rõ"), "Cao Minh Trí đã duyệt, CC-99 chưa rõ");
});

test("names of other people after a form of address are hidden too, without touching codes or common words", () => {
  const mask = nameMasker(PEOPLE).mask;
  assert.equal(mask("V/v trả lời kiến nghị của ông Trần Văn Bình"), "V/v trả lời kiến nghị của ông [họ tên]");
  assert.equal(mask("Ông Đỗ Văn An đề nghị, Cao Minh Trí và bà Lê Thị Hoa đi công tác"), "Ông [họ tên] đề nghị, CC-12 và bà [họ tên] đi công tác");
  assert.equal(mask("Gửi đồng chí Hà Văn Nam, chị Vy và anh em phòng"), "Gửi đồng chí [họ tên], chị [họ tên] và anh em phòng");
  assert.equal(mask("phối hợp với ông CC-12 trong tháng"), "phối hợp với ông CC-12 trong tháng");
  assert.equal(mask("Báo cáo của phòng Quản lý khoa học"), "Báo cáo của phòng Quản lý khoa học");
});

test("answers are shown as plain text without bold marks or headings", () => {
  assert.equal(plainText("## Kết quả\nĐã lưu **34 sản phẩm, 4 nhóm**.\n- Dòng **247** cần xem lại."), "Kết quả\nĐã lưu 34 sản phẩm, 4 nhóm.\n- Dòng 247 cần xem lại.");
  assert.equal(plainText("Điểm 2 * 3 = 6"), "Điểm 2 * 3 = 6");
});

test("prompts are files in the repository with the licence line removed before they are sent", () => {
  const raw = readFileSync(new URL("../web/src/agent/prompts/assistant.md", import.meta.url), "utf8");
  const text = promptText(raw, { hom_nay: "05/12/2026", nguoi_hoi: "CC-7", chuc_danh: "Chuyên viên", don_vi: "Phòng Quản lý công nghệ", vai_tro: "công chức" });
  assert.doesNotMatch(text, /SPDX/);
  assert.match(text, /Hôm nay là ngày 05\/12\/2026\. Người hỏi là CC-7, Chuyên viên, Phòng Quản lý công nghệ, có các vai trò: công chức\./);
  assert.doesNotMatch(text, /\{[a-z_]+\}/);
  assert.match(readFileSync(new URL("../web/src/agent/prompts/catalog.md", import.meta.url), "utf8"), /luu_de_xuat_danh_muc/);
});

test("the agent asks for tools, gets the answers it may read, and stops when it can reply", async () => {
  const sent: Record<string, unknown>[] = [];
  const steps: Step[] = [];
  const executed: string[] = [];
  const replies = [
    reply({ content: "", tool_calls: [call("a", "diem_thang", { nam: 2026, thang: 11 })] }),
    reply({ content: "Tháng 11 của Lưu Thị Phương Thảo được 76,4 điểm. CC-12 đã duyệt các công việc." }),
  ];
  const result = await runAgent({
    model: DEFAULT_MODEL,
    system: "Hệ thống",
    history: [{ role: "user", content: "Lưu Thị Phương Thảo hỏi lần trước" }],
    question: "Vì sao Lưu Thị Phương Thảo được 76,4 điểm?",
    tools: READ_TOOLS,
    mask: nameMasker(PEOPLE).mask,
    execute: async (name) => {
      executed.push(name);
      return { tong: 76.39, nguoi_duyet: "Cao Minh Trí" };
    },
    complete: async (body) => {
      sent.push(structuredClone(body));
      return replies.shift();
    },
    onStep: (step) => {
      steps.push(step);
    },
    now: () => 1000,
  });
  assert.equal(result.answer, "Tháng 11 của Lưu Thị Phương Thảo được 76,4 điểm. CC-12 đã duyệt các công việc.");
  assert.deepEqual(result.tools, ["diem_thang"]);
  assert.deepEqual(executed, ["diem_thang"]);
  assert.deepEqual(
    steps.map((step) => step.tools),
    [["diem_thang"], []],
  );
  assert.equal(steps[0]!.provider, "Fireworks");
  const outgoing = JSON.stringify(sent);
  assert.doesNotMatch(outgoing, /Phương Thảo|Minh Trí/);
  assert.match(outgoing, /CC-7/);
  assert.match(outgoing, /CC-12/);
});

test("a tool that fails gives the model the error instead of stopping, and the loop has an end", async () => {
  const sent: Record<string, unknown>[] = [];
  await assert.rejects(
    runAgent({
      model: DEFAULT_MODEL,
      system: "Hệ thống",
      history: [],
      question: "Hỏi",
      tools: READ_TOOLS,
      mask: (text) => text,
      execute: async () => {
        throw new Error("Không được đọc bảng period_results");
      },
      complete: async (body) => {
        sent.push(structuredClone(body));
        return reply({ content: "", tool_calls: [call(`c${sent.length}`, "truy_van", { bang: "period_results" })] });
      },
      maxSteps: 3,
    }),
    /hết 3 bước/,
  );
  assert.equal(sent.length, 3);
  assert.match(JSON.stringify(sent[1]), /Không được đọc bảng period_results/);
});

test("a run can replace the message shown when the model keeps calling tools until the limit", async () => {
  let calls = 0;
  await assert.rejects(
    runAgent({
      model: DEFAULT_MODEL,
      system: "Hệ thống",
      history: [],
      question: "Lập danh mục",
      tools: READ_TOOLS,
      mask: (text) => text,
      execute: async () => ({ loi: ["Còn 3 dòng chưa thuộc sản phẩm nào: 4, 5, 6."] }),
      complete: async () => {
        calls += 1;
        return reply({ content: "", tool_calls: [call(`c${calls}`, "truy_van", { bang: "assignments" })] });
      },
      maxSteps: 4,
      limitMessage: "Agent đã gọi model 4 lần mà chưa lập được đề xuất đạt kiểm tra.",
    }),
    (error: Error) => error.message === "Agent đã gọi model 4 lần mà chưa lập được đề xuất đạt kiểm tra.",
  );
  assert.equal(calls, 4);
});

test("a failed call to the AI service is reported as a step with the error", async () => {
  const steps: Step[] = [];
  await assert.rejects(
    runAgent({
      model: DEFAULT_MODEL,
      system: "Hệ thống",
      history: [],
      question: "Hỏi",
      tools: [],
      mask: (text) => text,
      execute: async () => null,
      complete: async () => ({ error: { message: "Provider returned error" } }),
      onStep: (step) => {
        steps.push(step);
      },
    }),
    /Dịch vụ AI báo lỗi/,
  );
  assert.equal(steps.length, 1);
  assert.match(String(steps[0]!.error), /Provider returned error/);
});

test("the read tools only send GET requests to the paths the screens already use, for the caller only", async () => {
  const paths: string[] = [];
  const execute = readExecutor({
    me: 7,
    periods: PERIODS,
    get: async (path) => {
      paths.push(path);
      if (path.startsWith("current_results")) {
        return [{ official_id: 7, general_points: 26, a: 0.85, b: 0.81, c: 0.49, result_points: 50.39, total: 76.39, score_level: "Hoàn thành nhiệm vụ" }];
      }
      if (path.startsWith("rpc/period_scores")) {
        return [
          { official_id: 7, total: 60 },
          { official_id: 8, total: 99 },
        ];
      }
      if (path.startsWith("catalogs")) {
        return [{ id: 3, name: "Danh mục năm 2026" }];
      }
      if (path.startsWith("catalog_products")) {
        return [{ level: 4, task: "Báo cáo đại hội đảng cấp tỉnh", output: "Báo cáo", points: 380, coefficient: 76, is_standard: false }];
      }
      return [];
    },
  });
  const closed = (await execute("diem_thang", { nam: 2026, thang: 11 })) as Record<string, unknown>;
  assert.equal(closed.total, 76.39);
  assert.match(String(closed.trang_thai_ky), /chính thức/);
  const open = (await execute("diem_thang", { nam: 2026, thang: 12 })) as Record<string, unknown>;
  assert.equal(open.total, 60);
  await execute("bang_diem_cong_viec", { nam: 2026, thang: 11 });
  assert.deepEqual(await execute("danh_muc_san_pham", { nam: 2026 }), {
    danh_muc: "Danh mục năm 2026",
    san_pham: [{ nhom: 4, nhiem_vu: "Báo cáo đại hội đảng cấp tỉnh", san_pham_dau_ra: "Báo cáo", diem: 380, he_so: 76, san_pham_chuan: false }],
  });
  await assert.rejects(execute("diem_thang", { nam: 2025, thang: 1 }), /Chưa có kỳ đánh giá tháng 1\/2025/);
  await assert.rejects(execute("ghi_diem", { tong: 100 }), /Không có công cụ ghi_diem/);
  assert.deepEqual(paths, [
    "current_results?official_id=eq.7&period_id=eq.30",
    "rpc/period_scores?period=31",
    `assignment_scores?official_id=eq.7&period_id=eq.30&order=due_on,id&select=${RESOURCES.assignment_scores!.join(",")}`,
    "catalogs?year=eq.2026&status=eq.approved&select=id,name",
    "catalog_products?catalog_id=eq.3&select=level,task,output,points,coefficient,is_standard&order=level,id",
  ]);
});

test("the general query reads only allowed tables and columns, never names, e-mail or results tables", () => {
  assert.equal(
    queryPath({ bang: "assignments", cot: ["id", "title", "due_on"], loc: [{ cot: "stage", phep: "eq", gia_tri: "open" }], sap_xep: { cot: "due_on" }, gioi_han: 5 }),
    "assignments?select=id%2Ctitle%2Cdue_on&stage=eq.open&order=due_on.asc&limit=5",
  );
  assert.equal(
    queryPath({ bang: "work_logs", loc: [{ cot: "assignment_id", phep: "in", gia_tri: [1, 2] }], gioi_han: 500 }),
    "work_logs?select=assignment_id%2Cperiod_id%2Cofficial_id%2Clogged_on%2Chours%2Ccontent&assignment_id=in.(1%2C2)&limit=50",
  );
  assert.match(queryPath({ bang: "assignments", cot: ["title"], loc: [{ cot: "title", phep: "ilike", gia_tri: "*báo cáo, tháng*" }] }), /title=ilike\.%22\*b%C3%A1o%20c%C3%A1o%2C%20th%C3%A1ng\*%22/);
  assert.equal(
    queryPath({ bang: "work_logs", cot: ["logged_on"], loc: [{ cot: "official_id", phep: "eq", gia_tri: "CC-23" }, { cot: "official_id", phep: "in", gia_tri: ["CC-7", 8] }] }),
    "work_logs?select=logged_on&official_id=eq.23&official_id=in.(7%2C8)&limit=20",
  );
  assert.throws(() => queryPath({ bang: "period_results" }), /Không được đọc bảng period_results/);
  assert.throws(() => queryPath({ bang: "officials", cot: ["id", "full_name"] }), /không cho đọc cột full_name/);
  assert.throws(() => queryPath({ bang: "officials", cot: ["email"] }), /không cho đọc cột email/);
  assert.throws(() => queryPath({ bang: "assignments", loc: [{ cot: "title", phep: "cs", gia_tri: "x" }] }), /phép so sánh cs/);
  assert.throws(() => queryPath({ bang: "assignments", loc: [{ cot: "id", phep: "eq", gia_tri: { or: "1" } }] }), /Giá trị lọc/);
  assert.throws(() => queryPath({ bang: "assignments", sap_xep: { cot: "basis" } }), /sắp xếp theo cột basis/);
  for (const columns of Object.values(RESOURCES)) {
    assert.ok(!columns.includes("full_name") && !columns.includes("email") && !columns.includes("user_id"));
  }
  assert.ok(!("monthly_forms" in RESOURCES) && !("appeals" in RESOURCES));
});

test("the assistant has no tool that writes", () => {
  const names = READ_TOOLS.map((tool) => tool.function.name);
  assert.deepEqual(names, ["cac_ky_danh_gia", "diem_thang", "bang_diem_cong_viec", "danh_muc_san_pham", "truy_van"]);
  const source = readFileSync(new URL("../web/src/agent/tools.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /\b(post|patch|remove|rpc)\(/);
  assert.doesNotMatch(source, /method:/);
});
