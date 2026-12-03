// SPDX-License-Identifier: Apache-2.0
import { spawnSync } from "node:child_process";
import { randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { type Account, EMAIL_DOMAIN, MANAGING_BODY, PEOPLE, SUPERIOR, UNITS } from "./sample/data.ts";
import { missingForms, pdfRenderer, type Print, printForm } from "./sample/forms.ts";
import {
  buildSample,
  type Calendar,
  CLOSED_PERIODS,
  closingLines,
  currentForms,
  currentStates,
  DECIDED_FORMS,
  fullName,
  HAS_DATA,
  label,
  OPEN_APPEALS,
  type Period,
  PERSONNEL,
  renderRevisions,
  renderSql,
  type Sample,
  type Start,
  startsOf,
  uploadsOf,
} from "./sample/generate.ts";
import { eachInParallel, fail, Failure, type FlowStart, Portal, startFlows, uploadAll } from "./sample/live.ts";

const REALM = "saigonos";
const USAGE = `Cách dùng: npm run sample-data -- [--home THƯ_MỤC] [--today YYYY-MM-DD]

Tạo dữ liệu mẫu của một sở giả định và tài khoản Keycloak cho từng công chức.
Lệnh chạy trên máy chủ đang chạy SaigonOS, sau khi đã cài đặt ứng dụng bằng saigonos apply.

  --home   Thư mục làm việc của SaigonOS, mặc định là biến SAIGONOS_HOME hoặc ~/saigonos
  --today  Ngày dùng để chia tháng, mặc định là ngày hiện tại của cơ sở dữ liệu`;

const FILES = new URL("./sample/files/", import.meta.url);
const ACCOUNTS: Account[] = [...PEOPLE, SUPERIOR];

interface User {
  id: string;
  email?: string;
}

function readEnv(home: string): Record<string, string> {
  let text: string;
  try {
    text = readFileSync(join(home, ".env"), "utf8");
  } catch {
    fail(`Không đọc được file .env trong thư mục làm việc ${home}. Hãy chạy saigonos init trước, hoặc chỉ đúng thư mục bằng --home.`);
  }
  return Object.fromEntries(
    text
      .split("\n")
      .filter((line) => line.includes("=") && !line.startsWith("#"))
      .map((line) => [line.slice(0, line.indexOf("=")).trim(), line.slice(line.indexOf("=") + 1).trim()]),
  );
}

function psql(home: string, sql: string): string[][] {
  const result = spawnSync(
    "docker",
    ["compose", "exec", "-T", "postgres", "psql", "-X", "-q", "-v", "ON_ERROR_STOP=1", "-At", "-F", "\t", "-U", "postgres", "-d", "saigonos"],
    { cwd: home, input: sql, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  if (result.error) {
    fail(`Không chạy được lệnh docker compose: ${result.error.message}`);
  }
  if (result.status !== 0) {
    fail(`Lệnh psql trong service postgres báo lỗi:\n${result.stderr.trim()}`);
  }
  return result.stdout
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => line.split("\t"));
}

function password(): string {
  const alphabet = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (;;) {
    const groups = Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => alphabet[randomInt(alphabet.length)]).join(""));
    const value = groups.join("-");
    if (/[a-z]/.test(value) && /[A-Z]/.test(value) && /[0-9]/.test(value)) {
      return value;
    }
  }
}

function validDay(day: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && new Date(`${day}T00:00:00Z`).toISOString().startsWith(day);
}

class Keycloak {
  private readonly base: string;
  private readonly secret: string;
  private token = "";
  private expires = 0;

  constructor(port: string, secret: string) {
    this.base = `http://localhost:${port}/auth`;
    this.secret = secret;
  }

  private async login(): Promise<string> {
    if (Date.now() < this.expires) {
      return this.token;
    }
    let response: Response;
    try {
      response = await fetch(`${this.base}/realms/master/protocol/openid-connect/token`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ grant_type: "password", client_id: "admin-cli", username: "admin", password: this.secret }),
      });
    } catch (error) {
      fail(`Không kết nối được tới Keycloak tại ${this.base}: ${(error as Error).message}`);
    }
    if (!response.ok) {
      fail(`Keycloak từ chối tài khoản quản trị admin, mã ${response.status}. Hãy kiểm tra KEYCLOAK_ADMIN_PASSWORD trong file .env.`);
    }
    const body = (await response.json()) as { access_token: string; expires_in: number };
    this.token = body.access_token;
    this.expires = Date.now() + (body.expires_in - 15) * 1000;
    return this.token;
  }

  async call(method: string, path: string, body?: unknown): Promise<Response> {
    const response = await fetch(`${this.base}/admin/realms/${REALM}${path}`, {
      method,
      headers: { Authorization: `Bearer ${await this.login()}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok && response.status !== 404) {
      fail(`Keycloak trả lời ${method} ${path} bằng mã ${response.status}: ${(await response.text()).slice(0, 300)}`);
    }
    return response;
  }
}

function representation(person: Account): Record<string, unknown> {
  return {
    username: person.username,
    enabled: true,
    firstName: person.given,
    lastName: person.family,
    email: `${person.username}@${EMAIL_DOMAIN}`,
    emailVerified: true,
    attributes: { unit: [person.unit] },
  };
}

function table(rows: string[][]): string {
  const widths = rows[0]!.map((_, column) => Math.max(...rows.map((row) => row[column]!.length)));
  return rows.map((row) => row.map((cell, column) => cell.padEnd(widths[column]!)).join("  ").trimEnd()).join("\n");
}

function timers(home: string, starts: Start[]): Map<string, Record<string, string>> {
  const days = [...new Set(starts.flatMap((start) => (start.task ? [start.task.due] : [])))];
  if (days.length === 0) {
    return new Map();
  }
  const rows = psql(home, `SELECT day::text, kpi.timer_variables(day)::text FROM unnest(ARRAY['${days.join("','")}']::date[]) AS day;`);
  return new Map(rows.map(([day, value]) => [day!, JSON.parse(value!) as Record<string, string>]));
}

function flowStarts(starts: Start[], accounts: Map<string, string>, dates: Map<string, Record<string, string>>): FlowStart[] {
  const now = `${new Date().toISOString().slice(0, 19)}Z`;
  const text = (value: string) => ({ value, type: "String" as const });
  return starts.map((start): FlowStart => {
    const reviewer = text(accounts.get(start.reviewer)!);
    if (!start.task) {
      return {
        process: "kpi.assignment",
        activity: start.activity,
        variables: { request_id: { value: start.proposal!.id, type: "Long" }, reviewer, started_at: text(now) },
      };
    }
    const timer = dates.get(start.task.due)!;
    return {
      process: "kpi.assignment",
      activity: start.activity,
      variables: {
        assignment_id: { value: start.task.id, type: "Long" },
        assignee: text(accounts.get(start.official)!),
        reviewer,
        due: text(timer.due!),
        remind_at: text(timer.remind_at!),
        overdue_at: text(timer.overdue_at!),
        started_at: text(now),
      },
    };
  });
}

function appealStarts(home: string): FlowStart[] {
  const now = `${new Date().toISOString().slice(0, 19)}Z`;
  return psql(home, `${OPEN_APPEALS};`).map(([id, overdue]) => ({
    process: "kpi.appeal",
    activity: "deadline",
    variables: {
      appeal_id: { value: Number(id), type: "Long" },
      overdue_at: { value: overdue!, type: "String" },
      started_at: { value: now, type: "String" },
    },
  }));
}

function blockersOf(home: string, period: Period): string[] {
  const id = `(SELECT id FROM kpi.periods WHERE kind = 'month' AND year = ${period.year} AND number = ${period.number})`;
  return psql(home, `SELECT message FROM kpi.close_blockers(${id}) WHERE kind <> 'running';`).map(([message]) => message!);
}

function decidedForms(home: string, accounts: Map<string, string>): Print[] {
  const usernames = new Map([...accounts].map(([username, id]) => [id, username]));
  return psql(home, `${DECIDED_FORMS};`).map(([period, official, year, user]) => ({
    printer: usernames.get(user!)!,
    official: Number(official),
    ...(period ? { period: Number(period) } : { year: Number(year) }),
  }));
}

function progress(done: string): (count: number, total: number) => void {
  return (count, total) => {
    if (count % 50 === 0 || count === total) {
      console.error(`${done} ${count}/${total} file.`);
    }
  };
}

interface Printed {
  closing: number;
  revised: number;
  annual: number;
}

function summary(sample: Sample, passwords: Map<string, string>, printed: Printed, flows: number, appeals: number, blockers: string[]): string {
  const number = (value: number): string => value.toLocaleString("vi-VN");
  const agency = UNITS[0]!;
  const approved = sample.approvedYears.map((year) => `năm ${year}`).join(" và ");
  const states = currentStates(sample);
  const drafts = currentForms(sample);
  const closed = sample.closed;
  const reports = sample.actions.filter((action) => action.upload).length;
  const lines = [
    `Đã tạo dữ liệu mẫu theo ngày ${sample.today.split("-").reverse().join("/")}.`,
    `- Cơ quan: ${agency.name}, gồm ${UNITS.length - 1} đơn vị và ${PEOPLE.length} công chức.`,
    `- Cơ quan quản lý: ${MANAGING_BODY.name}. ${SUPERIOR.title} ${fullName(SUPERIOR)} theo dõi, đánh giá và xếp loại Giám đốc.`,
    `- Danh mục sản phẩm ${approved} đã được ${SUPERIOR.title} ${fullName(SUPERIOR)} phê duyệt. Danh mục năm ${sample.draftYear} bị trả lại một lần, đã được trình lại và đang chờ phê duyệt.`,
    closed.length > 0
      ? `- Tháng ${label(closed[0]!)} đến tháng ${label(closed.at(-1)!)} đã tổng hợp và khóa kết quả.`
      : "- Chưa có tháng nào đã tổng hợp và khóa kết quả.",
    ...closingLines(sample.pending, blockers),
    `- Tháng ${label(sample.current)} đang làm có ${states.approved} công việc đã duyệt, ${states.waiting} chờ duyệt, ${states.rework} phải làm lại, ${states.overdue} quá hạn, ${states.open} chưa tới hạn và ${states.unable} báo không làm được.`,
    `- Tháng ${label(sample.current)} có ${drafts.complete} phiếu tháng đã ghi đủ và chờ ngày cuối kỳ để gửi, ${drafts.partial} phiếu đang soạn dở, ${drafts.none} công chức chưa lập phiếu.`,
    `- Tháng ${label(sample.pending)} và tháng ${label(sample.current)} có ${number(reports)} lần nộp kèm file PDF mẫu. File đã được quét mã độc và chia sẻ cho người duyệt.`,
    `- ${number(printed.closing)} phiếu Mẫu 01 của các tháng đã khóa, ${printed.revised} phiếu Mẫu 01 bản mới sau kiến nghị và ${printed.annual} phiếu Mẫu 02 đã được in ra file PDF.`,
    `- ${number(flows)} công việc và đề xuất chưa xong của tháng ${label(sample.pending)} và tháng ${label(sample.current)} có quy trình đang chờ ở đúng bước.`,
    `- Tháng ${label(sample.current)} có ${number(sample.logs.length)} dòng nhật ký công việc.`,
    `- ${appeals} kiến nghị còn mở có quy trình hẹn giờ theo dõi hạn giải quyết.`,
    `- Tổng cộng ${number(sample.tasks.length)} công việc được giao, ${number(sample.forms.length)} phiếu tháng, ${sample.appeals.length} kiến nghị.`,
    "",
    "Các trường hợp có trong dữ liệu:",
    ...sample.cases.map((item) => `- ${item}`),
    "",
    "Tài khoản đăng nhập. Mật khẩu chỉ hiện một lần ở đây:",
    table([
      ["Tài khoản", "Mật khẩu", "Họ và tên", "Chức vụ", "Đơn vị", "Role"],
      ...ACCOUNTS.map((person) => [person.username, passwords.get(person.username)!, fullName(person), person.title, person.unit, person.roles.join(", ")]),
    ]),
  ];
  return lines.join("\n");
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { home: { type: "string" }, today: { type: "string" }, help: { type: "boolean", short: "h" } } });
  if (values.help) {
    console.log(USAGE);
    return;
  }
  const home = resolve(values.home ?? process.env.SAIGONOS_HOME ?? join(homedir(), "saigonos"));
  const env = readEnv(home);
  if (values.today !== undefined && !validDay(values.today)) {
    fail(`Ngày ${values.today} không hợp lệ. Hãy ghi theo dạng YYYY-MM-DD, ví dụ 2026-12-10.`);
  }
  const [installed] = psql(home, "SELECT current_date, to_regnamespace('kpi') IS NOT NULL;");
  if (installed?.[1] !== "t") {
    fail("Chưa cài đặt ứng dụng kpi. Hãy chạy lệnh saigonos apply trong thư mục của ứng dụng trước.");
  }
  const [state, ...days] = psql(home, `SELECT ${HAS_DATA}, (kpi.current_config()).year_end_day;\nSELECT day, kind FROM kpi.calendar_days;`);
  if (state?.[0] === "t") {
    fail("Cơ sở dữ liệu đã có dữ liệu của ứng dụng kpi. Lệnh chỉ tạo dữ liệu mẫu cho ứng dụng vừa cài đặt, chưa có dữ liệu.");
  }
  const calendar: Calendar = new Map(days.map(([day, kind]) => [day!, kind as "holiday" | "workday"]));
  const sample = buildSample({ today: values.today ?? installed[0]!, yearEndDay: Number(state![1]), calendar });
  const render = await pdfRenderer();

  const keycloak = new Keycloak(env.SAIGONOS_KEYCLOAK_PORT ?? "", env.KEYCLOAK_ADMIN_PASSWORD ?? "");
  const roles = new Map<string, unknown>();
  for (const name of new Set(ACCOUNTS.flatMap((person) => person.roles))) {
    const response = await keycloak.call("GET", `/roles/${encodeURIComponent(name)}`);
    if (response.status === 404) {
      fail(`Keycloak chưa có realm role ${name}. Hãy chạy lệnh saigonos apply trong thư mục của ứng dụng trước.`);
    }
    roles.set(name, await response.json());
  }
  const existing = new Map<string, User>();
  for (const person of ACCOUNTS) {
    const response = await keycloak.call("GET", `/users?exact=true&username=${encodeURIComponent(person.username)}`);
    const [user] = (await response.json()) as User[];
    if (user) {
      existing.set(person.username, user);
    }
  }
  const foreign = [...existing].filter(([username, user]) => user.email !== `${username}@${EMAIL_DOMAIN}`).map(([username]) => username);
  if (foreign.length > 0) {
    fail(`Keycloak đã có tài khoản ${foreign.join(", ")} không do lệnh này tạo. Lệnh dừng và không thay đổi gì.`);
  }

  const created: string[] = [];
  const accounts = new Map<string, string>();
  const passwords = new Map<string, string>();
  const portal = new Portal(env.SAIGONOS_URL ?? "", passwords);
  try {
    for (const person of ACCOUNTS) {
      const secret = password();
      let id = existing.get(person.username)?.id;
      if (id) {
        await keycloak.call("PUT", `/users/${id}`, representation(person));
        await keycloak.call("PUT", `/users/${id}/reset-password`, { type: "password", value: secret, temporary: false });
      } else {
        const response = await keycloak.call("POST", "/users", {
          ...representation(person),
          credentials: [{ type: "password", value: secret, temporary: false }],
        });
        id = response.headers.get("Location")?.split("/").pop();
        if (!id) {
          fail(`Keycloak không trả về mã của tài khoản ${person.username}.`);
        }
        created.push(id);
      }
      await keycloak.call(
        "POST",
        `/users/${id}/role-mappings/realm`,
        person.roles.map((name) => roles.get(name)),
      );
      accounts.set(person.username, id);
      passwords.set(person.username, secret);
    }
    const uploads = uploadsOf(sample);
    console.error(`Đang tải lên ${uploads.length} file mẫu bằng tài khoản của từng công chức...`);
    const files = await uploadAll(portal, uploads, accounts, FILES, progress("Đã tải lên"));
    psql(home, renderSql(sample, accounts, files));
  } catch (error) {
    for (const id of created) {
      await keycloak.call("DELETE", `/users/${id}`).catch(() => undefined);
    }
    throw error;
  }
  const print = (job: Print): Promise<number> => printForm(portal, render, job);
  const closing = await missingForms(portal, PERSONNEL, psql(home, `${CLOSED_PERIODS};`).map(([id]) => Number(id)));
  console.error(`Đang in ${closing.length} phiếu Mẫu 01 của các tháng đã khóa bằng tài khoản tổ chức cán bộ...`);
  await eachInParallel(closing, print, progress("Đã in"));
  const revisions = renderRevisions(sample, accounts);
  if (revisions) {
    psql(home, revisions);
  }
  const decided = decidedForms(home, accounts);
  console.error(`Đang in ${decided.length} phiếu của kết quả mới sau kiến nghị và của quyết định xếp loại năm bằng tài khoản người quyết định...`);
  await eachInParallel(decided, print, progress("Đã in"));
  const printed = { closing: closing.length, revised: decided.filter((job) => "period" in job).length, annual: decided.filter((job) => "year" in job).length };
  const starts = startsOf(sample);
  const flows = startFlows(home, env.CORE_OPERATON_PASSWORD ?? "", flowStarts(starts, accounts, timers(home, starts)));
  const appeals = startFlows(home, env.CORE_OPERATON_PASSWORD ?? "", appealStarts(home));
  console.log(summary(sample, passwords, printed, flows, appeals, blockersOf(home, sample.pending)));
}

main().catch((error: unknown) => {
  console.error(error instanceof Failure ? error.message : error);
  process.exitCode = 1;
});
