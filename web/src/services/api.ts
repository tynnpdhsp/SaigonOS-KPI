// SPDX-License-Identifier: Apache-2.0
import { expire, token } from "./auth";

const API = "/apps/kpi/api/";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function send(url: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${await token()}`);
  if (init.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  let reply: Response;
  try {
    reply = await fetch(url, { ...init, headers });
  } catch {
    throw new ApiError("Không kết nối được tới máy chủ. Hãy kiểm tra mạng rồi thử lại.", 0);
  }
  if (reply.status === 401) {
    expire();
    throw new ApiError("Phiên đăng nhập đã kết thúc", 401);
  }
  if (!reply.ok) {
    let message = `Máy chủ trả về mã ${reply.status}`;
    try {
      const body = (await reply.json()) as { code?: string; message?: string; detail?: string };
      message = body.code === "SGN03" ? "Tài khoản của bạn không được phép thực hiện thao tác này." : (body.message ?? body.detail ?? message);
    } catch {
      message = `Máy chủ trả về mã ${reply.status}`;
    }
    throw new ApiError(message, reply.status);
  }
  return reply;
}

export async function get<T>(path: string): Promise<T> {
  return (await (await send(API + path)).json()) as T;
}

export async function post<T>(path: string, body: unknown): Promise<T> {
  const reply = await send(API + path, { method: "POST", body: JSON.stringify(body), headers: { Prefer: "return=representation" } });
  return (await reply.json()) as T;
}

export async function patch<T>(path: string, body: unknown): Promise<T> {
  const reply = await send(API + path, { method: "PATCH", body: JSON.stringify(body), headers: { Prefer: "return=representation" } });
  return (await reply.json()) as T;
}

export async function rpc<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const text = await (await send(`${API}rpc/${name}`, { method: "POST", body: JSON.stringify(body) })).text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export async function remove(path: string): Promise<void> {
  await send(API + path, { method: "DELETE" });
}

export async function core<T>(path: string, init: RequestInit = {}): Promise<T> {
  return (await (await send(`/core/${path}`, init)).json()) as T;
}

export async function coreCall(path: string, init: RequestInit = {}): Promise<void> {
  await send(`/core/${path}`, init);
}

export async function upload(url: string, file: File): Promise<void> {
  await send(url, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
}
