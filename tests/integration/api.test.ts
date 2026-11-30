// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { before, test } from "node:test";
import { PEOPLE } from "../../scripts/sample/data.ts";

const HOME = process.env.SAIGONOS_HOME ?? join(homedir(), "saigonos");
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const ENV = Object.fromEntries(
  readFileSync(join(HOME, ".env"), "utf8")
    .split("\n")
    .filter((line) => line.includes("=") && !line.startsWith("#"))
    .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]),
) as Record<string, string>;
const BASE = ENV.SAIGONOS_URL!;
const REALM = "saigonos";
const APP = "kpi";
const TODAY = "2026-12-10";
const LOGINS = ["ltpthao", "cmtri", "dtttam", "lqthinh"];

interface User {
  token: string;
  official: number;
  claims: { unit?: string; realm_access: { roles: string[] } };
}

interface Reply {
  status: number;
  body: string;
  json: () => unknown;
}

const users = new Map<string, User>();
const months = new Map<number, number>();

async function send(method: string, url: string, options: { token?: string; json?: unknown; form?: Record<string, string>; cookie?: string } = {}): Promise<Response> {
  const headers: Record<string, string> = {};
  let body: string | undefined;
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

async function read(response: Response): Promise<Reply> {
  const body = await response.text();
  return { status: response.status, body, json: () => JSON.parse(body) };
}

function cookiesOf(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";", 1)[0])
    .join("; ");
}

async function login(name: string, password: string): Promise<string> {
  const redirect = `${BASE}/apps/${APP}/`;
  const verifier = randomBytes(32).toString("base64url");
  const query = new URLSearchParams({
    client_id: APP,
    redirect_uri: redirect,
    response_type: "code",
    scope: "openid",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  });
  const endpoint = `${BASE}/auth/realms/${REALM}/protocol/openid-connect`;
  const page = await send("GET", `${endpoint}/auth?${query}`);
  const html = await page.text();
  assert.equal(page.status, 200, html.slice(0, 300));
  const action = /action="([^"]+)"/.exec(html)![1]!.replaceAll("&amp;", "&");
  const sent = await send("POST", action, { form: { username: name, password }, cookie: cookiesOf(page) });
  assert.equal(sent.status, 302, (await sent.text()).slice(0, 300));
  const code = new URL(sent.headers.get("Location")!).searchParams.get("code")!;
  const exchanged = await read(
    await send("POST", `${endpoint}/token`, {
      form: { grant_type: "authorization_code", client_id: APP, redirect_uri: redirect, code, code_verifier: verifier },
    }),
  );
  assert.equal(exchanged.status, 200, exchanged.body);
  return (exchanged.json() as { access_token: string }).access_token;
}

function psql(sql: string): string {
  const result = spawnSync(
    "docker",
    ["compose", "exec", "-T", "postgres", "psql", "-v", "ON_ERROR_STOP=1", "-At", "-U", "postgres", "-d", "saigonos"],
    { cwd: HOME, input: sql, encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

function pairs(sql: string): Map<string, string> {
  return new Map(psql(sql).split("\n").map((line) => line.split("=") as [string, string]));
}

function sampleData(): { status: number | null; stdout: string; stderr: string } {
  return spawnSync(process.execPath, ["scripts/sample-data.ts", "--home", HOME, "--today", TODAY], { cwd: ROOT, encoding: "utf8" });
}

async function api(user: User | null, method: string, path: string, json?: unknown): Promise<Reply> {
  return read(await send(method, `${BASE}/apps/${APP}/api/${path}`, { token: user?.token, json }));
}

function person(username: string): User {
  return users.get(username)!;
}

before(async () => {
  const result = sampleData();
  assert.equal(result.status, 0, `${result.stderr}\n${result.stdout}`);
  const passwords = new Map<string, string>();
  for (const line of result.stdout.split("\n")) {
    const [username, password] = line.split(/\s+/);
    if (username && password && PEOPLE.some((item) => item.username === username)) {
      passwords.set(username, password);
    }
  }
  assert.equal(passwords.size, PEOPLE.length, result.stdout);
  for (const [number, id] of pairs("SELECT number || '=' || id FROM kpi.periods WHERE year = 2026")) {
    months.set(Number(number), Number(id));
  }
  const officials = pairs("SELECT user_id || '=' || id FROM kpi.officials");
  for (const username of LOGINS) {
    const token = await login(username, passwords.get(username)!);
    const claims = JSON.parse(Buffer.from(token.split(".")[1]!, "base64url").toString()) as User["claims"] & { sub: string };
    users.set(username, { token, claims, official: Number(officials.get(claims.sub)) });
  }
});

async function visibleOfficials(username: string): Promise<number[]> {
  const reply = await api(person(username), "GET", "assignments?select=official_id");
  assert.equal(reply.status, 200, reply.body);
  return [...new Set((reply.json() as { official_id: number }[]).map((row) => row.official_id))].sort((a, b) => a - b);
}

function officialsOf(where: string): number[] {
  return psql(`SELECT officials.id FROM kpi.officials JOIN kpi.units ON units.id = unit_id ${where} ORDER BY officials.id`)
    .split("\n")
    .map(Number);
}

test("sample accounts carry the roles and the unit of each official", () => {
  for (const username of LOGINS) {
    const spec = PEOPLE.find((item) => item.username === username)!;
    const { claims } = person(username);
    assert.equal(claims.unit, spec.unit);
    assert.deepEqual(claims.realm_access.roles.filter((role) => role.startsWith("kpi.")).sort(), [...spec.roles].sort());
  }
});

test("a civil servant sees only their own tasks through the api", async () => {
  assert.deepEqual(await visibleOfficials("ltpthao"), [person("ltpthao").official]);
});

test("a department head sees their department and not the other ones", async () => {
  assert.deepEqual(await visibleOfficials("cmtri"), officialsOf("WHERE units.code = 'SKHCN-QLCN'"));
});

test("personnel staff and leaders see the whole agency", async () => {
  const everyone = officialsOf("");
  assert.equal(everyone.length, PEOPLE.length);
  assert.deepEqual(await visibleOfficials("dtttam"), everyone);
  assert.deepEqual(await visibleOfficials("lqthinh"), everyone);
});

test("a closed month cannot be changed through the api", async () => {
  const reply = await api(person("cmtri"), "PATCH", `assignments?period_id=eq.${months.get(6)}&official_id=eq.${person("ltpthao").official}`, {
    rework_count: 2,
  });
  assert.equal(reply.status, 403, reply.body);
  assert.match(reply.body, /Kỳ đã chốt/);
});

test("only personnel staff close a month", async () => {
  const reply = await api(person("ltpthao"), "POST", "rpc/close_period", { period: months.get(11) });
  assert.equal(reply.status, 403, reply.body);
  assert.equal((reply.json() as { code: string }).code, "SGN03");
});

test("this month cannot be closed before every task is reviewed", async () => {
  const reply = await api(person("dtttam"), "POST", "rpc/close_period", { period: months.get(12) });
  assert.equal(reply.status, 400, reply.body);
  assert.match(reply.body, /chưa đủ dữ liệu/);
});

test("personnel staff close last month of the sample data", async () => {
  const reply = await api(person("dtttam"), "POST", "rpc/close_period", { period: months.get(11) });
  assert.equal(reply.status, 200, reply.body);
  assert.equal(reply.json(), PEOPLE.length);
});

test("scores of a closed month are kept and shown to their owner", async () => {
  const reply = await api(person("ltpthao"), "POST", "rpc/period_scores", { period: months.get(6) });
  assert.equal(reply.status, 200, reply.body);
  const rows = reply.json() as { official_id: number; total: number }[];
  const stored = psql(`SELECT total FROM kpi.period_results WHERE period_id = ${months.get(6)} AND official_id = ${person("ltpthao").official}`);
  assert.deepEqual(
    rows.map((row) => [row.official_id, Number(row.total)]),
    [[person("ltpthao").official, Number(stored)]],
  );
});

test("calls without a token are refused", async () => {
  const reply = await api(null, "GET", "assignments");
  assert.equal(reply.status, 401, reply.body);
});

test("the sample data command stops when the app already has data", () => {
  const result = sampleData();
  assert.equal(result.status, 1, result.stdout);
  assert.match(result.stderr, /đã có dữ liệu của ứng dụng kpi/);
});

test("saigonos doctor has a line for the app", () => {
  const result = spawnSync("saigonos", ["doctor", "--home", HOME], { encoding: "utf8" });
  assert.match(
    result.stdout,
    /^BÌNH THƯỜNG\s+Ứng dụng kpi\s+ứng dụng trả lời tại \/apps\/kpi\/, API đòi đăng nhập theo luật truy cập$/m,
    result.stdout,
  );
});
