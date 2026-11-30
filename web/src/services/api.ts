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
  if (init.body !== undefined) {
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
      const body = (await reply.json()) as { message?: string; detail?: string };
      message = body.message ?? body.detail ?? message;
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

export async function core<T>(path: string, init: RequestInit = {}): Promise<T> {
  return (await (await send(`/core/${path}`, init)).json()) as T;
}
