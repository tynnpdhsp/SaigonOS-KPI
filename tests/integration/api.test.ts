// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { before, test } from "node:test";
import { PEOPLE, SUPERIOR } from "../../scripts/sample/data.ts";
import { core, upload } from "./support/flow.ts";
import { APP, BASE, HOME, login, pairs, psql, read, type Reply, send } from "./support/stack.ts";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const TODAY = "2026-12-10";
const LOGINS = ["ltpthao", "cmtri", "dtttam", "lqthinh", "vtmhanh", "hmdat"];
const ACCOUNTS = [...PEOPLE, SUPERIOR];

interface User {
  token: string;
  official: number;
  claims: { unit?: string; realm_access: { roles: string[] } };
}

const users = new Map<string, User>();
const months = new Map<number, number>();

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
    if (username && password && ACCOUNTS.some((item) => item.username === username)) {
      passwords.set(username, password);
    }
  }
  assert.equal(passwords.size, ACCOUNTS.length, result.stdout);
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
    const spec = ACCOUNTS.find((item) => item.username === username)!;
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
  const everyone = officialsOf("WHERE NOT EXISTS (SELECT FROM kpi.units AS agency WHERE agency.managed_by = units.id)");
  assert.equal(everyone.length, PEOPLE.length);
  assert.deepEqual(await visibleOfficials("dtttam"), everyone);
  assert.deepEqual(await visibleOfficials("lqthinh"), everyone);
});

test("the head of the managing body sees only the agency head", async () => {
  assert.deepEqual(await visibleOfficials("hmdat"), [person("lqthinh").official]);
});

async function dossier(username: string): Promise<string> {
  const personnel = person("dtttam");
  const holder = { token: async () => personnel.token };
  const files: string[] = [];
  for (const name of ["bien-ban-hop.pdf", "y-kien-cap-uy.pdf"]) {
    const id = await upload(holder, name, "application/pdf", `%PDF-1.4\n${name}\n`, "clean");
    for (const role of ["kpi.lanh-dao", "kpi.cap-tren"]) {
      const shared = await core(holder, "PUT", `files/${id}/shares/roles/${role}`);
      assert.equal(shared.status, 201, shared.body);
    }
    files.push(id);
  }
  const proposals = await api(personnel, "GET", `rpc/annual_proposals?year=2026&official_id=eq.${person(username).official}`);
  assert.equal(proposals.status, 200, proposals.body);
  const [proposal] = proposals.json() as { proposed_level: string }[];
  const created = await api(personnel, "POST", "annual_dossiers", {
    official_id: person(username).official,
    year: 2026,
    minutes_file: files[0],
    party_file: files[1],
    proposed_level: proposal!.proposed_level,
  });
  assert.equal(created.status, 201, created.body);
  return proposal!.proposed_level;
}

test("annual decisions follow Article 10: the managing body rates the agency head, the agency head rates the others", async () => {
  const levels = new Map<string, string>();
  for (const username of ["lqthinh", "vtmhanh"]) {
    levels.set(username, await dossier(username));
  }
  const decision = (username: string) => ({
    official_id: person(username).official,
    year: 2026,
    level: levels.get(username) ?? "good",
    decision_number: "15/QĐ-UBND",
    decision_date: "2026-12-10",
  });
  const deputy = await api(person("vtmhanh"), "POST", "annual_ratings", decision("ltpthao"));
  assert.equal(deputy.status, 403, deputy.body);
  const personnel = await api(person("dtttam"), "POST", "annual_ratings", decision("ltpthao"));
  assert.equal(personnel.status, 403, personnel.body);
  const own = await api(person("lqthinh"), "POST", "annual_ratings", decision("lqthinh"));
  assert.equal(own.status, 400, own.body);
  assert.match(own.body, /Không tự quyết định xếp loại của mình/);
  const chair = await api(person("hmdat"), "POST", "annual_ratings", decision("lqthinh"));
  assert.equal(chair.status, 201, chair.body);
  const director = await api(person("lqthinh"), "POST", "annual_ratings", decision("vtmhanh"));
  assert.equal(director.status, 201, director.body);
  const decider = (username: string) => Number(psql(`SELECT decided_by FROM kpi.annual_ratings WHERE year = 2026 AND official_id = ${person(username).official}`));
  assert.equal(decider("lqthinh"), person("hmdat").official);
  assert.equal(decider("vtmhanh"), person("lqthinh").official);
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

test("this month cannot be closed before it ends and every form is confirmed", async () => {
  const reply = await api(person("dtttam"), "POST", "rpc/close_period", { period: months.get(12) });
  assert.equal(reply.status, 400, reply.body);
  assert.match(reply.body, /Chưa tổng hợp và khóa được kết quả tháng 12\/2026/);
});

test("last month of the sample data cannot be closed while a task and the form of the director wait", async () => {
  const reply = await api(person("dtttam"), "POST", "rpc/close_period", { period: months.get(11) });
  assert.equal(reply.status, 400, reply.body);
  assert.match(
    reply.body,
    /vì còn 2 việc chưa xong: Công việc số \d+ của Lê Quang Thịnh đang chờ duyệt; Phiếu của Lê Quang Thịnh đang chờ Hoàng Minh Đạt xác nhận/,
  );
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
