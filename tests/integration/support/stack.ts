// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const HOME = process.env.SAIGONOS_HOME ?? join(homedir(), "saigonos");
export const ENV = Object.fromEntries(
  readFileSync(join(HOME, ".env"), "utf8")
    .split("\n")
    .filter((line) => line.includes("=") && !line.startsWith("#"))
    .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]),
) as Record<string, string>;
export const BASE = ENV.SAIGONOS_URL!;
export const REALM = "saigonos";
export const APP = "kpi";
const ENDPOINT = `${BASE}/auth/realms/${REALM}/protocol/openid-connect`;
const REDIRECT = `${BASE}/apps/${APP}/`;

export interface Reply {
  status: number;
  body: string;
  json: () => unknown;
}

export interface Options {
  token?: string;
  json?: unknown;
  form?: Record<string, string>;
  cookie?: string;
  body?: BodyInit;
  headers?: Record<string, string>;
}

export interface Tokens {
  access: string;
  refresh: string;
}

export async function send(method: string, url: string, options: Options = {}): Promise<Response> {
  const headers: Record<string, string> = { ...options.headers };
  let body: BodyInit | undefined = options.body;
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.cookie) {
    headers.Cookie = options.cookie;
  }
  if (options.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.json);
  }
  if (options.form) {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    body = new URLSearchParams(options.form).toString();
  }
  return fetch(url, { method, headers, body, redirect: "manual" });
}

export async function read(response: Response): Promise<Reply> {
  const body = await response.text();
  return { status: response.status, body, json: () => JSON.parse(body) };
}

function cookiesOf(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";", 1)[0])
    .join("; ");
}

export async function signIn(name: string, password: string): Promise<Tokens> {
  const verifier = randomBytes(32).toString("base64url");
  const query = new URLSearchParams({
    client_id: APP,
    redirect_uri: REDIRECT,
    response_type: "code",
    scope: "openid",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  });
  const page = await send("GET", `${ENDPOINT}/auth?${query}`);
  const html = await page.text();
  assert.equal(page.status, 200, html.slice(0, 300));
  const action = /action="([^"]+)"/.exec(html)![1]!.replaceAll("&amp;", "&");
  const sent = await send("POST", action, { form: { username: name, password }, cookie: cookiesOf(page) });
  assert.equal(sent.status, 302, (await sent.text()).slice(0, 300));
  const code = new URL(sent.headers.get("Location")!).searchParams.get("code")!;
  const exchanged = await read(
    await send("POST", `${ENDPOINT}/token`, {
      form: { grant_type: "authorization_code", client_id: APP, redirect_uri: REDIRECT, code, code_verifier: verifier },
    }),
  );
  assert.equal(exchanged.status, 200, exchanged.body);
  const tokens = exchanged.json() as { access_token: string; refresh_token: string };
  return { access: tokens.access_token, refresh: tokens.refresh_token };
}

export async function login(name: string, password: string): Promise<string> {
  return (await signIn(name, password)).access;
}

export async function refresh(token: string): Promise<Reply> {
  return read(await send("POST", `${ENDPOINT}/token`, { form: { grant_type: "refresh_token", client_id: APP, refresh_token: token } }));
}

export function psql(sql: string): string {
  const result = spawnSync(
    "docker",
    ["compose", "exec", "-T", "postgres", "psql", "-v", "ON_ERROR_STOP=1", "-At", "-U", "postgres", "-d", "saigonos"],
    { cwd: HOME, input: sql, encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

export function pairs(sql: string): Map<string, string> {
  return new Map(psql(sql).split("\n").map((line) => line.split("=") as [string, string]));
}

function quoted(text: string): string {
  return `"${text.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
}

export function operaton(method: string, path: string, json?: unknown): unknown {
  const config = [
    `url = ${quoted(`http://127.0.0.1:8080/operaton/engine-rest/${path}`)}`,
    `user = ${quoted(`core:${ENV.CORE_OPERATON_PASSWORD}`)}`,
    `request = ${quoted(method)}`,
    ...(json === undefined ? [] : ['header = "Content-Type: application/json"', `data = ${quoted(JSON.stringify(json))}`]),
  ];
  const result = spawnSync("docker", ["compose", "exec", "-T", "operaton", "curl", "--silent", "--show-error", "--fail-with-body", "--config", "-"], {
    cwd: HOME,
    input: `${config.join("\n")}\n`,
    encoding: "utf8",
  });
  assert.equal(result.status, 0, `${result.stderr}${result.stdout}`);
  return result.stdout === "" ? null : JSON.parse(result.stdout);
}

export class KeycloakAdmin {
  private token = "";
  private expires = 0;

  private async login(): Promise<string> {
    if (Date.now() < this.expires) {
      return this.token;
    }
    const reply = await read(
      await send("POST", `http://localhost:${ENV.SAIGONOS_KEYCLOAK_PORT}/auth/realms/master/protocol/openid-connect/token`, {
        form: { grant_type: "password", client_id: "admin-cli", username: "admin", password: ENV.KEYCLOAK_ADMIN_PASSWORD! },
      }),
    );
    assert.equal(reply.status, 200, reply.body);
    const body = reply.json() as { access_token: string; expires_in: number };
    this.token = body.access_token;
    this.expires = Date.now() + (body.expires_in - 15) * 1000;
    return this.token;
  }

  async call(method: string, path: string, json?: unknown): Promise<Reply> {
    return read(
      await send(method, `http://localhost:${ENV.SAIGONOS_KEYCLOAK_PORT}/auth/admin/realms/${REALM}${path}`, {
        token: await this.login(),
        json,
      }),
    );
  }

  async userId(username: string): Promise<string> {
    const reply = await this.call("GET", `/users?exact=true&username=${encodeURIComponent(username)}`);
    assert.equal(reply.status, 200, reply.body);
    const [user] = reply.json() as { id: string }[];
    assert.ok(user, username);
    return user.id;
  }
}

export async function eventually<T>(check: () => Promise<T | undefined>, what: string, seconds = 30): Promise<T> {
  const deadline = Date.now() + seconds * 1000;
  for (;;) {
    const found = await check();
    if (found !== undefined) {
      return found;
    }
    assert.ok(Date.now() < deadline, `Hết ${seconds} giây mà chưa thấy ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}
