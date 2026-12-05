// SPDX-License-Identifier: Apache-2.0
export const PROVIDER = Object.freeze({ data_collection: "deny", zdr: true, require_parameters: true, sort: "throughput" });
export const DEFAULT_MODEL = "deepseek/deepseek-v4.1-flash-1017";
export const HISTORY_LIMIT = 20;
const MODEL_PATTERN = /^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*(:[a-z0-9-]+)?$/;
const TOOL_RESULT_LIMIT = 40_000;
const HONORIFIC = /(^|[\s,;(])((?:[ÔôOo]ng|[Bb]à|[Aa]nh|[Cc]hị|[Đđ]ồng chí|[Đđ]\/c)\s+)(\p{Lu}\p{Ll}*(?:\s+\p{Lu}\p{Ll}*){0,4})(?![\p{L}\d-])/gu;

export interface ToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
}

export interface ToolSpec {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export interface Usage {
  prompt_tokens: number | null;
  completion_tokens: number | null;
  cost: number | null;
}

export interface Reply {
  message: ChatMessage;
  usage: Usage;
  provider: string | null;
}

export interface Step {
  tools: string[];
  usage: Usage;
  provider: string | null;
  durationMs: number;
  error: string | null;
}

export interface Masker {
  mask(text: string): string;
  unmask(text: string): string;
}

export interface AgentRun {
  model: string;
  system: string;
  history: ChatMessage[];
  question: string;
  tools: ToolSpec[];
  execute(name: string, args: Record<string, unknown>): Promise<unknown>;
  complete(body: Record<string, unknown>): Promise<unknown>;
  mask(text: string): string;
  onStep?(step: Step): void | Promise<void>;
  maxSteps?: number;
  limitMessage?: string;
  maxTokens?: number;
  now?(): number;
}

export interface AgentResult {
  answer: string;
  tools: string[];
  steps: number;
}

export function promptText(raw: string, values: Record<string, string> = {}): string {
  const body = raw.replace(/^<!--[^\n]*-->\r?\n/, "").trim();
  return body.replace(/\{([a-z_]+)\}/g, (match, key: string) => values[key] ?? match);
}

export function plainText(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .trim();
}

export function allowedModel(model: string): boolean {
  return model.length <= 100 && MODEL_PATTERN.test(model) && !model.endsWith(":free");
}

export function chatBody(model: string, messages: ChatMessage[], tools: ToolSpec[], maxTokens: number): Record<string, unknown> {
  if (!allowedModel(model)) {
    throw new Error("Tên model không hợp lệ hoặc là model miễn phí có đuôi :free");
  }
  return {
    model,
    messages,
    ...(tools.length > 0 ? { tools, tool_choice: "auto" } : {}),
    temperature: 0.2,
    max_tokens: maxTokens,
    reasoning: { enabled: false },
    usage: { include: true },
    provider: { ...PROVIDER },
  };
}

function count(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

export function readReply(body: unknown): Reply {
  const data = (body ?? {}) as {
    choices?: { message?: { content?: unknown; tool_calls?: unknown } }[];
    usage?: Record<string, unknown>;
    provider?: unknown;
    error?: { message?: unknown };
  };
  if (data.error) {
    throw new Error(`Dịch vụ AI báo lỗi: ${String(data.error.message ?? "không rõ lý do")}`);
  }
  const message = data.choices?.[0]?.message;
  if (!message) {
    throw new Error("Dịch vụ AI không trả về câu trả lời");
  }
  const calls = Array.isArray(message.tool_calls) ? (message.tool_calls as ToolCall[]) : [];
  return {
    message: {
      role: "assistant",
      content: typeof message.content === "string" ? message.content : "",
      ...(calls.length > 0 ? { tool_calls: calls } : {}),
    },
    usage: {
      prompt_tokens: count(data.usage?.prompt_tokens),
      completion_tokens: count(data.usage?.completion_tokens),
      cost: count(data.usage?.cost),
    },
    provider: typeof data.provider === "string" ? data.provider : null,
  };
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function nameMasker(people: { id: number; full_name: string }[]): Masker {
  const named = people.filter((person) => person.full_name.trim().length > 0).sort((a, b) => b.full_name.length - a.full_name.length);
  const byCode = new Map(named.map((person) => [`CC-${person.id}`, person.full_name]));
  const names = named.length > 0 ? new RegExp(named.map((person) => escape(person.full_name)).join("|"), "gu") : null;
  const codes = /\bCC-(\d+)\b/g;
  const ids = new Map(named.map((person) => [person.full_name, person.id]));
  return {
    mask: (text) =>
      (names ? text.replace(names, (name) => `CC-${ids.get(name)}`) : text).replace(
        HONORIFIC,
        (_, before: string, title: string) => `${before}${title}[họ tên]`,
      ),
    unmask: (text) => text.replace(codes, (code) => byCode.get(code) ?? code),
  };
}

function parseArguments(text: string): Record<string, unknown> {
  if (!text.trim()) {
    return {};
  }
  const value = JSON.parse(text) as unknown;
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Tham số của công cụ phải là một đối tượng JSON");
  }
  return value as Record<string, unknown>;
}

function failure(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function runAgent(run: AgentRun): Promise<AgentResult> {
  const now = run.now ?? Date.now;
  const maxSteps = run.maxSteps ?? 6;
  const messages: ChatMessage[] = [
    { role: "system", content: run.system },
    ...run.history.slice(-HISTORY_LIMIT).map((message) => ({ role: message.role, content: run.mask(message.content) })),
    { role: "user", content: run.mask(run.question) },
  ];
  const used: string[] = [];
  for (let step = 1; step <= maxSteps; step += 1) {
    const started = now();
    let reply: Reply;
    try {
      reply = readReply(await run.complete(chatBody(run.model, messages, run.tools, run.maxTokens ?? 1500)));
    } catch (error) {
      await run.onStep?.({ tools: [], usage: { prompt_tokens: null, completion_tokens: null, cost: null }, provider: null, durationMs: now() - started, error: failure(error) });
      throw error;
    }
    const calls = reply.message.tool_calls ?? [];
    await run.onStep?.({ tools: calls.map((call) => call.function.name), usage: reply.usage, provider: reply.provider, durationMs: now() - started, error: null });
    if (calls.length === 0) {
      return { answer: plainText(reply.message.content), tools: used, steps: step };
    }
    messages.push({ role: "assistant", content: reply.message.content, tool_calls: calls });
    for (const call of calls) {
      used.push(call.function.name);
      let result: unknown;
      try {
        result = await run.execute(call.function.name, parseArguments(call.function.arguments));
      } catch (error) {
        result = { loi: failure(error) };
      }
      messages.push({ role: "tool", tool_call_id: call.id, content: run.mask(JSON.stringify(result ?? null)).slice(0, TOOL_RESULT_LIMIT) });
    }
  }
  throw new Error(run.limitMessage ?? `Agent đã dùng hết ${maxSteps} bước mà chưa trả lời xong. Hãy hỏi ngắn gọn hơn.`);
}
