// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { before, test } from "node:test";

const HOME = process.env.SAIGONOS_HOME ?? join(homedir(), "saigonos");
const ENV = Object.fromEntries(
  readFileSync(join(HOME, ".env"), "utf8")
    .split("\n")
    .filter((line) => line.includes("=") && !line.startsWith("#"))
    .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]),
) as Record<string, string>;
const BASE = ENV.SAIGONOS_URL!;
const KEYCLOAK = `http://localhost:${ENV.SAIGONOS_KEYCLOAK_PORT}/auth`;
const REALM = "saigonos";
const APP = "kpi";

interface User {
  key: string;
  role: string;
  id: string;
  name: string;
  password: string;
  token: string;
  official: number;
}

interface Reply {
  status: number;
  body: string;
  json: () => unknown;
}

const users = new Map<string, User>();
const periods = new Map<number, number>();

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

async function adminToken(): Promise<string> {
  const reply = await read(
    await send("POST", `${KEYCLOAK}/realms/master/protocol/openid-connect/token`, {
      form: { grant_type: "password", client_id: "admin-cli", username: "admin", password: ENV.KEYCLOAK_ADMIN_PASSWORD! },
    }),
  );
  assert.equal(reply.status, 200, reply.body);
  return (reply.json() as { access_token: string }).access_token;
}

async function newUser(key: string, role: string): Promise<Pick<User, "id" | "name" | "password">> {
  const token = await adminToken();
  const name = `kpi-${key}-${randomBytes(3).toString("hex")}`;
  const password = randomBytes(12).toString("base64url");
  const created = await send("POST", `${KEYCLOAK}/admin/realms/${REALM}/users`, {
    token,
    json: {
      username: name,
      enabled: true,
      firstName: "Người",
      lastName: "Thử",
      email: `${name}@example.com`,
      emailVerified: true,
      credentials: [{ type: "password", value: password, temporary: false }],
    },
  });
  assert.equal(created.status, 201, await created.text());
  const id = created.headers.get("Location")!.split("/").pop()!;
  const found = await read(await send("GET", `${KEYCLOAK}/admin/realms/${REALM}/roles/${role}`, { token }));
  assert.equal(found.status, 200, found.body);
  const granted = await send("POST", `${KEYCLOAK}/admin/realms/${REALM}/users/${id}/role-mappings/realm`, {
    token,
    json: [found.json()],
  });
  assert.equal(granted.status, 204, await granted.text());
  return { id, name, password };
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

async function api(user: User | null, method: string, path: string, json?: unknown): Promise<Reply> {
  return read(await send(method, `${BASE}/apps/${APP}/api/${path}`, { token: user?.token, json }));
}

const PEOPLE = [
  { key: "director", role: "kpi.lanh-dao", unit: "SO", position: "LD", title: "Giám đốc", kind: "head" },
  { key: "headA", role: "kpi.truong-phong", unit: "PA", position: "QL", title: "Trưởng phòng", kind: "head" },
  { key: "staffA", role: "kpi.cong-chuc", unit: "PA", position: "CV", title: "Chuyên viên", kind: "staff" },
  { key: "headB", role: "kpi.truong-phong", unit: "PB", position: "QL", title: "Trưởng phòng", kind: "head" },
  { key: "staffB", role: "kpi.cong-chuc", unit: "PB", position: "CV", title: "Chuyên viên", kind: "staff" },
  { key: "hr", role: "kpi.to-chuc-can-bo", unit: "SO", position: "CV", title: "Chuyên viên tổ chức", kind: "staff" },
];

before(async () => {
  const accounts = new Map<string, Pick<User, "id" | "name" | "password">>();
  for (const person of PEOPLE) {
    accounts.set(person.key, await newUser(person.key, person.role));
  }
  const values = PEOPLE.map(
    (person) => `('${accounts.get(person.key)!.id}', '${person.key}', '${person.unit}', '${person.position}', '${person.title}', '${person.kind}')`,
  ).join(",\n");
  psql(`
    SET ROLE kpi;
    SET search_path = kpi;
    INSERT INTO units (code, name) VALUES ('SO', 'Sở thử nghiệm');
    INSERT INTO units (parent_id, code, name)
    SELECT units.id, v.code, v.name FROM units, (VALUES ('PA', 'Phòng A'), ('PB', 'Phòng B')) AS v (code, name) WHERE units.code = 'SO';
    INSERT INTO job_positions (code, name, peer_group) VALUES ('LD', 'Lãnh đạo', 'lanh-dao'), ('QL', 'Quản lý', 'quan-ly'), ('CV', 'Chuyên viên', 'chuyen-mon');
    INSERT INTO officials (user_id, full_name, unit_id, job_position_id, title, role, started_on)
    SELECT v.user_id, v.full_name, units.id, job_positions.id, v.title, v.role, '2026-01-01'
    FROM (VALUES ${values}) AS v (user_id, full_name, unit, position, title, role)
    JOIN units ON units.code = v.unit JOIN job_positions ON job_positions.code = v.position;
    INSERT INTO periods (year, number) VALUES (2026, 6), (2026, 11);
    INSERT INTO assignments (period_id, official_id, basis, title, output, coefficient, quantity, due_on, completed_quantity, completed_on, approved_at)
    SELECT periods.id, officials.id, 'outside', 'Báo cáo tháng', 'Báo cáo', 1, 1, '2026-06-15', 1, '2026-06-15', now()
    FROM officials, periods WHERE periods.number = 6;
    INSERT INTO monthly_forms (period_id, official_id, submitted_at)
    SELECT periods.id, officials.id, now() FROM officials, periods WHERE periods.number = 6;
    INSERT INTO general_scores (period_id, official_id, criterion, self_score, confirmed_score)
    SELECT periods.id, officials.id, code, max_points, max_points FROM officials, periods, general_criteria WHERE periods.number = 6;
    UPDATE monthly_forms SET confirmed_at = now(),
        confirmed_by = coalesce(evaluator_of(official_id), (SELECT id FROM officials WHERE full_name = 'hr'));
    INSERT INTO leader_assessments (period_id, official_id, organizing, unity)
    SELECT periods.id, officials.id, 'full', 'full' FROM officials, periods WHERE periods.number = 6 AND officials.role <> 'staff';
    SELECT close_period(id) FROM periods WHERE number = 6;
    INSERT INTO assignments (period_id, official_id, basis, title, output, coefficient, quantity, due_on)
    SELECT periods.id, officials.id, 'outside', 'Soạn công văn', 'Công văn', 1, 2, '2026-11-20'
    FROM officials, periods WHERE periods.number = 11;
  `);
  for (const line of psql("SELECT number || '=' || id FROM kpi.periods").split("\n")) {
    const [number, id] = line.split("=");
    periods.set(Number(number), Number(id));
  }
  const officials = new Map(
    psql("SELECT full_name || '=' || id FROM kpi.officials")
      .split("\n")
      .map((line) => line.split("=") as [string, string]),
  );
  for (const person of PEOPLE) {
    const account = accounts.get(person.key)!;
    users.set(person.key, {
      ...account,
      key: person.key,
      role: person.role,
      token: await login(account.name, account.password),
      official: Number(officials.get(person.key)),
    });
  }
});

function person(key: string): User {
  return users.get(key)!;
}

async function visibleOfficials(key: string): Promise<number[]> {
  const reply = await api(person(key), "GET", "assignments?select=official_id");
  assert.equal(reply.status, 200, reply.body);
  return [...new Set((reply.json() as { official_id: number }[]).map((row) => row.official_id))].sort((a, b) => a - b);
}

test("a civil servant sees only their own tasks through the api", async () => {
  assert.deepEqual(await visibleOfficials("staffA"), [person("staffA").official]);
});

test("a department head sees their department and not the other one", async () => {
  assert.deepEqual(await visibleOfficials("headA"), [person("headA").official, person("staffA").official].sort((a, b) => a - b));
});

test("personnel staff and leaders see the whole agency", async () => {
  const everyone = PEOPLE.map((entry) => person(entry.key).official).sort((a, b) => a - b);
  assert.deepEqual(await visibleOfficials("hr"), everyone);
  assert.deepEqual(await visibleOfficials("director"), everyone);
});

test("a closed month cannot be changed through the api", async () => {
  const june = periods.get(6)!;
  const reply = await api(person("headA"), "PATCH", `assignments?period_id=eq.${june}&official_id=eq.${person("staffA").official}`, {
    rework_count: 2,
  });
  assert.equal(reply.status, 403, reply.body);
  assert.match(reply.body, /Kỳ đã chốt/);
});

test("only personnel staff close a month", async () => {
  const reply = await api(person("staffA"), "POST", "rpc/close_period", { period: periods.get(11) });
  assert.equal(reply.status, 403, reply.body);
  assert.equal((reply.json() as { code: string }).code, "SGN03");
});

test("scores of a closed month are kept and shown to their owner", async () => {
  const reply = await api(person("staffA"), "POST", "rpc/period_scores", { period: periods.get(6) });
  assert.equal(reply.status, 200, reply.body);
  const rows = reply.json() as { official_id: number; total: number }[];
  assert.deepEqual(rows.map((row) => [row.official_id, Number(row.total)]), [[person("staffA").official, 100]]);
});

test("calls without a token are refused", async () => {
  const reply = await api(null, "GET", "assignments");
  assert.equal(reply.status, 401, reply.body);
});
