// SPDX-License-Identifier: Apache-2.0
import { nameMasker, promptText, runAgent, type Step } from "../agent/agent";
import { catalogExecutor, type DraftContent, PROPOSAL_TOOL, readRegister, type RegisterRow, registerLines } from "../agent/catalogDraft";
import assistantPrompt from "../agent/prompts/assistant.md?raw";
import catalogPrompt from "../agent/prompts/catalog.md?raw";
import { READ_TOOLS, readExecutor } from "../agent/tools";
import type { Directory } from "../model/types";
import { date, today } from "../utils/format";
import { get, rpc } from "./api";
import { expire, roles, token } from "./auth";

export interface AgentSettings {
  enabled: boolean;
  model: string;
  updated_by: number | null;
  updated_at: string | null;
}

export interface KeyStatus {
  configured: boolean;
  usage: number | null;
  limit: number | null;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
  tools?: string[];
}

export interface AgentCall {
  id: number;
  called_at: string;
  caller_id: number;
  feature: "assistant" | "catalog";
  model: string;
  provider: string | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  cost: number | null;
  duration_ms: number;
  tools: string[];
  status: "ok" | "error";
  error: string | null;
}

export interface AgentProposal {
  id: number;
  catalog_id: number;
  created_at: string;
  model: string;
  source_rows: number;
  content: DraftContent;
  applied_at: string | null;
}

const CATALOG_STEPS = 10;

export const TESTED_MODELS = [
  { value: "deepseek/deepseek-v4.1-flash-1017", note: "Mặc định. Trả lời nhanh, lập danh mục đúng mức điểm của sổ tay." },
  { value: "openai/gpt-oss-120b", note: "Trả lời nhanh, lập danh mục chưa tốt bằng." },
];

export const TOOL_LABELS: Record<string, string> = {
  cac_ky_danh_gia: "các kỳ đánh giá",
  diem_thang: "điểm tháng",
  bang_diem_cong_viec: "bảng điểm từng công việc",
  danh_muc_san_pham: "danh mục sản phẩm",
  truy_van: "dữ liệu công việc",
  luu_de_xuat_danh_muc: "lưu đề xuất nháp",
};

const ROLE_NAMES: Record<string, string> = {
  "kpi.cong-chuc": "công chức",
  "kpi.truong-phong": "trưởng phòng",
  "kpi.to-chuc-can-bo": "tổ chức cán bộ",
  "kpi.lanh-dao": "lãnh đạo cơ quan",
  "kpi.cap-tren": "người đứng đầu cơ quan quản lý",
};

export class AgentError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function explainAi(status: number, body: string, retry: string | null): string {
  let detail = "";
  try {
    const data = JSON.parse(body) as { error?: { message?: string }; detail?: string };
    detail = data.error?.message ?? "";
  } catch {
    detail = "";
  }
  if (status === 503) {
    return "Máy chủ chưa được cài đặt khóa của dịch vụ AI nên trợ lý chưa dùng được.";
  }
  if (status === 429) {
    return `Bạn đã gửi quá nhiều câu hỏi trong một phút. Hãy thử lại sau ${retry ?? "60"} giây.`;
  }
  if (status === 402) {
    return "Tài khoản dịch vụ AI đã hết tiền. Hãy báo tổ chức cán bộ.";
  }
  if (status === 404 && detail.includes("No endpoints")) {
    return "Model đang chọn không có nhà cung cấp nào đáp ứng điều kiện không lưu dữ liệu. Hãy chọn model khác ở trang Giám sát trợ lý AI.";
  }
  if (status === 403) {
    return "Bạn không có quyền dùng trợ lý AI.";
  }
  if (status === 504) {
    return "Dịch vụ AI trả lời quá lâu. Hãy thử lại.";
  }
  if (status === 502) {
    return "Dịch vụ AI đang không trả lời được. Hãy thử lại sau ít phút.";
  }
  return detail ? `Dịch vụ AI không nhận yêu cầu: ${detail}` : `Dịch vụ AI báo lỗi ${status}. Hãy thử lại.`;
}

async function ai<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${await token()}`);
  if (init.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }
  let reply: Response;
  try {
    reply = await fetch(`/core/ext/kpi/ai/${path}`, { ...init, headers });
  } catch {
    throw new AgentError("Không kết nối được tới máy chủ. Hãy kiểm tra mạng rồi thử lại.", 0);
  }
  if (reply.status === 401) {
    expire();
    throw new AgentError("Phiên đăng nhập đã kết thúc", 401);
  }
  if (!reply.ok) {
    throw new AgentError(explainAi(reply.status, await reply.text(), reply.headers.get("Retry-After")), reply.status);
  }
  return (await reply.json()) as T;
}

export async function agentSettings(): Promise<AgentSettings> {
  const rows = await get<AgentSettings[]>("agent_settings?select=enabled,model,updated_by,updated_at");
  return rows[0] ?? { enabled: false, model: TESTED_MODELS[0]!.value, updated_by: null, updated_at: null };
}

export async function keyStatus(): Promise<KeyStatus> {
  try {
    const reply = await ai<{ data?: { usage?: number; limit?: number | null } }>("key");
    return { configured: true, usage: reply.data?.usage ?? null, limit: reply.data?.limit ?? null };
  } catch (error) {
    if (error instanceof AgentError && error.status === 503) {
      return { configured: false, usage: null, limit: null };
    }
    throw error;
  }
}

export async function setAgent(enabled: boolean, model: string): Promise<void> {
  await rpc("set_agent", { enabled, model });
}

export async function agentCalls(): Promise<AgentCall[]> {
  return get<AgentCall[]>("agent_calls?order=called_at.desc&limit=300");
}

export async function proposal(id: number): Promise<AgentProposal | undefined> {
  return (await get<AgentProposal[]>(`agent_proposals?id=eq.${id}`))[0];
}

export async function applyProposal(id: number): Promise<number> {
  return rpc<number>("apply_catalog_proposal", { proposal: id });
}

function record(feature: "assistant" | "catalog", model: string) {
  return async (step: Step) => {
    try {
      await rpc("record_agent_call", {
        feature,
        model,
        provider: step.provider,
        prompt_tokens: step.usage.prompt_tokens,
        completion_tokens: step.usage.completion_tokens,
        cost: step.usage.cost,
        duration_ms: Math.round(step.durationMs),
        tools: step.tools,
        status: step.error ? "error" : "ok",
        error: step.error,
      });
    } catch {
      return;
    }
  };
}

function completion(body: Record<string, unknown>): Promise<unknown> {
  return ai("chat/completions", { method: "POST", body: JSON.stringify(body) });
}

function masker(directory: Directory) {
  return nameMasker([...directory.officials.values()].map(({ id, full_name }) => ({ id, full_name })));
}

export async function askAssistant(
  directory: Directory,
  settings: AgentSettings,
  question: string,
  history: ChatTurn[],
  onStep?: (step: Step) => void,
): Promise<ChatTurn> {
  const names = masker(directory);
  const save = record("assistant", settings.model);
  const result = await runAgent({
    model: settings.model,
    system: promptText(assistantPrompt, {
      hom_nay: date(today()),
      nguoi_hoi: `CC-${directory.me.id}`,
      chuc_danh: directory.me.title ?? "công chức",
      don_vi: directory.unit?.name ?? "chưa rõ đơn vị",
      vai_tro: roles().flatMap((role) => (ROLE_NAMES[role] ? [ROLE_NAMES[role]] : [])).join(", ") || "công chức",
    }),
    history: history.map(({ role, content }) => ({ role, content })),
    question,
    tools: READ_TOOLS,
    execute: readExecutor({ me: directory.me.id, periods: directory.periods, get }),
    complete: completion,
    mask: names.mask,
    onStep: async (step) => {
      onStep?.(step);
      await save(step);
    },
  });
  return { role: "assistant", content: names.unmask(result.answer), tools: result.tools };
}

export interface RegisterPreview {
  rows: RegisterRow[];
  lines: string[];
}

export async function previewRegister(directory: Directory, file: File): Promise<RegisterPreview> {
  const register = await readRegister(file);
  if (register.errors.length > 0) {
    throw new Error(register.errors.join(" "));
  }
  return { rows: register.rows, lines: registerLines(register.rows, masker(directory).mask).split("\n") };
}

export async function draftCatalog(
  directory: Directory,
  settings: AgentSettings,
  catalog: { id: number; year: number },
  register: RegisterPreview,
  onStep?: (step: Step) => void,
): Promise<{ proposal: number; answer: string }> {
  const names = masker(directory);
  const save = record("catalog", settings.model);
  const session = catalogExecutor(readExecutor({ me: directory.me.id, periods: directory.periods, get }), register.rows.length, (content) =>
    rpc<number>("save_catalog_proposal", { catalog: catalog.id, model: settings.model, source_rows: register.rows.length, content }),
  );
  const result = await runAgent({
    model: settings.model,
    system: promptText(catalogPrompt, { nam_danh_muc: String(catalog.year), nam_truoc: String(catalog.year - 1) }),
    history: [],
    question: `Sổ đăng ký văn bản đi 12 tháng, ${register.rows.length} dòng:\n${register.lines.join("\n")}`,
    tools: [READ_TOOLS.find((tool) => tool.function.name === "danh_muc_san_pham")!, PROPOSAL_TOOL],
    execute: session.execute,
    complete: completion,
    mask: names.mask,
    maxSteps: CATALOG_STEPS,
    limitMessage: `Agent đã gọi model ${CATALOG_STEPS} lần mà chưa lập được đề xuất đạt kiểm tra. Hãy bấm Lập đề xuất để chạy lại.`,
    maxTokens: 12000,
    onStep: async (step) => {
      onStep?.(step);
      await save(step);
    },
  });
  const saved = session.saved();
  if (saved === null) {
    throw new Error(`Agent chưa lưu được đề xuất hợp lệ. ${names.unmask(result.answer)}`.trim());
  }
  return { proposal: saved, answer: names.unmask(result.answer) };
}
