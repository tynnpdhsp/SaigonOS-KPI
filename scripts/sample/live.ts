// SPDX-License-Identifier: Apache-2.0
import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Upload } from "./generate.ts";

export class Failure extends Error {}

export function fail(message: string): never {
  throw new Failure(message);
}

const CLIENT = "kpi";
const FORM = { "Content-Type": "application/x-www-form-urlencoded" };
const FRESH = 45_000;
const WORKERS = 4;
const ATTEMPTS = 20;
const RETRIED = [401, 429, 502, 503, 504];
export const CORE_RETRIED = [...RETRIED, 500];

interface Tokens {
  access: string;
  refresh: string;
  at: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function withRetry(
  send: (attempt: number) => Promise<Response>,
  renew: () => Promise<unknown>,
  pause = 2000,
  retried = RETRIED,
): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    let reply: Response;
    try {
      reply = await send(attempt);
    } catch (error) {
      if (!(error instanceof TypeError) || attempt >= ATTEMPTS) {
        throw error;
      }
      await sleep(pause);
      continue;
    }
    if (!retried.includes(reply.status) || attempt >= ATTEMPTS) {
      return reply;
    }
    await reply.arrayBuffer();
    if (reply.status === 401) {
      await renew();
    } else {
      await sleep(pause);
    }
  }
}

function cookiesOf(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";", 1)[0])
    .join("; ");
}

export class Portal {
  private readonly base: string;
  private readonly passwords: Map<string, string>;
  private readonly sessions = new Map<string, Promise<Tokens>>();

  constructor(base: string, passwords: Map<string, string>) {
    this.base = base.replace(/\/+$/, "");
    this.passwords = passwords;
  }

  private get endpoint(): string {
    return `${this.base}/auth/realms/saigonos/protocol/openid-connect`;
  }

  private async exchange(username: string, body: Record<string, string>): Promise<Tokens | undefined> {
    const reply = await fetch(`${this.endpoint}/token`, { method: "POST", headers: FORM, body: new URLSearchParams({ client_id: CLIENT, ...body }) });
    if (!reply.ok) {
      return undefined;
    }
    const tokens = (await reply.json()) as { access_token: string; refresh_token: string };
    return { access: tokens.access_token, refresh: tokens.refresh_token, at: Date.now() };
  }

  private async signIn(username: string): Promise<Tokens> {
    const verifier = randomBytes(32).toString("base64url");
    const redirect = `${this.base}/apps/${CLIENT}/`;
    const query = new URLSearchParams({
      client_id: CLIENT,
      redirect_uri: redirect,
      response_type: "code",
      scope: "openid",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "S256",
    });
    let page: Response;
    try {
      page = await fetch(`${this.endpoint}/auth?${query}`, { redirect: "manual" });
    } catch (error) {
      fail(`Không kết nối được tới ${this.base}: ${(error as Error).message}. Hãy kiểm tra SAIGONOS_URL trong file .env.`);
    }
    const action = /action="([^"]+)"/.exec(await page.text())?.[1]?.replaceAll("&amp;", "&");
    if (page.status !== 200 || !action) {
      fail(`Không mở được trang đăng nhập của Keycloak cho ${username}, mã ${page.status}.`);
    }
    const sent = await fetch(action, {
      method: "POST",
      redirect: "manual",
      headers: { ...FORM, Cookie: cookiesOf(page) },
      body: new URLSearchParams({ username, password: this.passwords.get(username) ?? "" }),
    });
    const location = sent.headers.get("Location");
    const code = sent.status === 302 && location ? new URL(location).searchParams.get("code") : null;
    const tokens = code ? await this.exchange(username, { grant_type: "authorization_code", redirect_uri: redirect, code, code_verifier: verifier }) : undefined;
    if (!tokens) {
      fail(`Tài khoản ${username} không đăng nhập được qua Keycloak, mã ${sent.status}.`);
    }
    return tokens;
  }

  private async token(username: string, renew = false): Promise<string> {
    const saved = this.sessions.get(username);
    let tokens = saved ? await saved : undefined;
    if (!tokens || renew || Date.now() - tokens.at > FRESH) {
      const old = tokens;
      const next = (old ? this.exchange(username, { grant_type: "refresh_token", refresh_token: old.refresh }) : Promise.resolve(undefined)).then(
        (refreshed) => refreshed ?? this.signIn(username),
      );
      this.sessions.set(username, next);
      tokens = await next;
    }
    return tokens.access;
  }

  private call(username: string, method: string, path: string, body?: BodyInit, type?: string, retried = RETRIED): Promise<Response> {
    return withRetry(
      async (attempt) => {
        const headers: Record<string, string> = { Authorization: `Bearer ${await this.token(username, attempt > 0 && attempt % 5 === 0)}` };
        if (type) {
          headers["Content-Type"] = type;
        }
        return fetch(path.startsWith("http") ? path : `${this.base}${path}`, { method, headers, body });
      },
      () => this.token(username, true),
      undefined,
      retried,
    );
  }

  async rpc<T>(username: string, name: string, body: Record<string, unknown>): Promise<T> {
    const reply = await this.call(username, "POST", `/apps/${CLIENT}/api/rpc/${name}`, JSON.stringify(body), "application/json");
    if (!reply.ok) {
      fail(`API của ứng dụng từ chối lời gọi ${name} của ${username}, mã ${reply.status}: ${(await reply.text()).slice(0, 300)}`);
    }
    return (await reply.json()) as T;
  }

  async store(owner: string, name: string, content: Blob, users: string[], roles: string[]): Promise<string> {
    const declared = await this.call(
      owner,
      "POST",
      "/core/files",
      JSON.stringify({ name, type: "application/pdf", size: content.size }),
      "application/json",
      CORE_RETRIED,
    );
    if (declared.status !== 201) {
      fail(`Không khai báo được file ${name}, mã ${declared.status}: ${(await declared.text()).slice(0, 300)}`);
    }
    const { id, upload_url: url } = (await declared.json()) as { id: string; upload_url: string };
    const sent = await this.call(owner, "PUT", new URL(url, this.base).toString(), content, "application/pdf", CORE_RETRIED);
    if (!sent.ok) {
      fail(`Không gửi được nội dung file ${name}, mã ${sent.status}: ${(await sent.text()).slice(0, 300)}`);
    }
    for (let waited = 0; ; waited += 500) {
      const reply = await this.call(owner, "GET", `/core/files/${id}`, undefined, undefined, CORE_RETRIED);
      const { status } = (await reply.json()) as { status: string };
      if (status === "clean") {
        break;
      }
      if (status === "infected") {
        fail(`ClamAV đánh dấu file ${name} có mã độc.`);
      }
      if (waited > 300_000) {
        fail(`Hết 5 phút mà file ${name} chưa quét mã độc xong. Hãy kiểm tra service clamav bằng saigonos doctor.`);
      }
      await sleep(500);
    }
    const targets = [...new Set(users)].map((user) => `users/${user}`).concat(roles.map((role) => `roles/${role}`));
    for (const target of targets) {
      const shared = await this.call(owner, "PUT", `/core/files/${id}/shares/${target}`, undefined, undefined, CORE_RETRIED);
      if (!shared.ok) {
        fail(`Không chia sẻ được file ${name} cho ${target}, mã ${shared.status}.`);
      }
    }
    return id;
  }
}

export async function eachInParallel<T>(items: T[], work: (item: T) => Promise<unknown>, progress: (done: number, total: number) => void): Promise<void> {
  let next = 0;
  let done = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      await work(items[next++]!);
      progress(++done, items.length);
    }
  };
  await Promise.all(Array.from({ length: WORKERS }, worker));
}

export async function uploadAll(
  portal: Portal,
  uploads: Upload[],
  accounts: Map<string, string>,
  folder: URL,
  progress: (done: number, total: number) => void,
): Promise<Map<string, string>> {
  const contents = new Map<string, Blob>();
  for (const template of new Set(uploads.map((upload) => upload.template))) {
    contents.set(template, new Blob([readFileSync(new URL(`${template}.pdf`, folder))], { type: "application/pdf" }));
  }
  const files = new Map<string, string>();
  await eachInParallel(
    uploads,
    async (upload) => {
      files.set(upload.key, await portal.store(upload.owner, upload.name, contents.get(upload.template)!, [accounts.get(upload.reviewer)!], []));
    },
    progress,
  );
  return files;
}

function quoted(text: string): string {
  return `"${text.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
}

export interface FlowStart {
  process: "kpi.assignment" | "kpi.appeal";
  activity: string;
  variables: Record<string, { value: string | number; type: "String" | "Long" }>;
}

export function startFlows(home: string, password: string, starts: FlowStart[]): number {
  if (starts.length === 0) {
    return 0;
  }
  const config = starts
    .map((start) =>
      [
        `url = ${quoted(`http://127.0.0.1:8080/operaton/engine-rest/process-definition/key/${start.process}/tenant-id/kpi/start`)}`,
        `user = ${quoted(`core:${password}`)}`,
        `header = "Content-Type: application/json"`,
        `data = ${quoted(
          JSON.stringify({
            variables: start.variables,
            startInstructions: [{ type: "startBeforeActivity", activityId: start.activity }],
            skipCustomListeners: true,
            skipIoMappings: true,
          }),
        )}`,
        `write-out = "\\n"`,
      ].join("\n"),
    )
    .join("\nnext\n");
  const result = spawnSync(
    "docker",
    ["compose", "exec", "-T", "operaton", "curl", "--silent", "--show-error", "--fail-with-body", "--fail-early", "--config", "-"],
    { cwd: home, input: `${config}\n`, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 },
  );
  if (result.error) {
    fail(`Không chạy được lệnh docker compose: ${result.error.message}`);
  }
  if (result.status !== 0) {
    fail(`Operaton không mở được quy trình của dữ liệu mẫu: ${`${result.stderr} ${result.stdout}`.trim().slice(-500)}`);
  }
  return result.stdout.split("\n").filter((line) => line.includes('"id"')).length;
}
