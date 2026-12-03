// SPDX-License-Identifier: Apache-2.0
import {
  AGENCY,
  ANNUAL,
  EXTRA_WORK,
  GROUPS,
  MANAGING_BODY,
  NEXT_YEAR_POINTS,
  NEXT_YEAR_PRODUCTS,
  ORG_RATINGS,
  PEOPLE,
  PLACE,
  POSITIONS,
  PRODUCTS,
  REQUESTS,
  STANDARD_HOURS,
  SUPERIOR,
  SUPERVISION,
  TEMPLATES,
  TEXTS,
  UNITS,
  type Account,
  type Person,
  type Product,
  type Profile,
} from "./data.ts";

export type Calendar = Map<string, "holiday" | "workday">;
type Value = string | number | boolean | null | undefined;

export interface Options {
  today: string;
  yearEndDay: number;
  calendar: Calendar;
}

export interface Period {
  year: number;
  number: number;
  from: string;
  to: string;
}

export interface Task {
  id: number;
  official: string;
  period: Period;
  basis: "catalog" | "outside" | "hours";
  task?: string;
  title: string;
  output: string;
  coefficient: number;
  share: number;
  hours?: number;
  kind: "planned" | "extra" | "adhoc";
  quantity: number;
  due: string;
  assigner: string;
  assignedAt: string;
  transferred: boolean;
  from?: string;
  done?: number;
  doneOn?: string;
  approver?: string;
  approvedAt?: string;
  rework: number;
  delayExcuse?: string;
  qualityExcuse?: string;
  excuser?: string;
  origin?: Task;
  unable?: string;
  unableAt?: string;
}

export type Stage = "open" | "submitted" | "unable" | "approved" | "transferred";

export interface Upload {
  key: string;
  owner: string;
  reviewer: string;
  name: string;
  template: string;
}

export interface Action {
  task?: Task;
  proposal?: Proposal;
  kind: "report" | "unable" | "review" | "handle" | "decide";
  actor: string;
  at: string;
  done?: number;
  outcome?: string;
  reason?: string;
  delayExcuse?: string;
  qualityExcuse?: string;
  receiver?: string;
  upload?: Upload;
}

export interface Proposal {
  id: number;
  official: string;
  period: Period;
  task?: string;
  coefficient?: number;
  title: string;
  output: string;
  quantity: number;
  due: string;
  reason: string;
  status: "pending" | "accepted" | "rejected";
  reviewer: string;
  createdAt: string;
  decidedAt?: string;
  decision?: string;
  accepted?: Task;
}

export interface Log {
  task: Task;
  day: string;
  hours: number;
  content: string;
  at: string;
}

export interface Start {
  activity: "work" | "review" | "handle" | "decide";
  task?: Task;
  proposal?: Proposal;
  official: string;
  reviewer: string;
}

export interface Score {
  criterion: string;
  self: number;
  confirmed?: number;
  reason?: string;
}

export interface Form {
  official: string;
  period: Period;
  strengths: string;
  weaknesses?: string;
  submittedAt?: string;
  comment?: string;
  confirmer?: string;
  confirmedAt?: string;
  scores: Score[];
}

export interface Assessment {
  official: string;
  period: Period;
  organizing?: string;
  unity?: string;
  assessor: string;
}

export interface Appeal {
  official: string;
  period: Period;
  content: string;
  receivedOn: string;
  response?: string;
  responder?: string;
  respondedAt?: string;
  raise?: number;
}

export interface CatalogReview {
  year: number;
  action: "submit" | "return" | "approve";
  actor: string;
  at: string;
  reason?: string;
}

export interface AnnualPlan {
  year: number;
  forms: { official: string; at: string }[];
  dossiers: { official: string; unit: string; proposal: "raw" | "good"; at: string }[];
  decisions: string[];
  decisionDate: string;
  minutes: Upload[];
}

export interface Sample {
  today: string;
  history: Period[];
  closed: Period[];
  pending: Period;
  current: Period;
  approvedYears: number[];
  draftYear: number;
  catalogReviews: CatalogReview[];
  people: Person[];
  tasks: Task[];
  forms: Form[];
  assessments: Assessment[];
  absences: { official: string; year: number; month: number; reason: string; note: string }[];
  conditions: { official: string; year: number; decidedOn: string; note: string }[];
  ratings: { unit: string; year: number; level: string }[];
  appeals: Appeal[];
  annual?: AnnualPlan;
  actions: Action[];
  proposals: Proposal[];
  logs: Log[];
  held?: Task;
  risk?: string;
  totals: Map<string, Map<string, number>>;
  cases: string[];
}

interface Plan {
  person: Person;
  random: Random;
  tasks: Task[];
}

interface Adjustment {
  criterion: string;
  amount: number;
  reason: string;
}

type Adjust = "late" | "rework" | "partial";

const STEPS: [Adjust, number][][] = [
  [
    ["partial", Infinity],
    ["rework", Infinity],
    ["late", Infinity],
  ],
  [
    ["partial", Infinity],
    ["late", 1],
    ["rework", Infinity],
    ["late", Infinity],
  ],
];
const FAIR_STEPS: [Adjust, number][] = [
  ["partial", Infinity],
  ["late", Infinity],
  ["rework", Infinity],
];

const DAY = 86_400_000;
const RATE = 0.25;
const BANDS: Record<Profile, [number, number]> = { excellent: [93, 99], good: [76, 89.5], fair: [58, 68.5] };
const GENERAL: Record<Profile, [number, number]> = { excellent: [29.5, 30], good: [26.5, 29], fair: [24, 26.5] };
const CRITERIA: [string, number][] = [
  ["I.1", 5],
  ["I.2", 5],
  ["II.1", 2.5],
  ["II.2", 2.5],
  ["II.3", 2.5],
  ["II.4", 2.5],
  ["III.1", 2.5],
  ["III.2", 2.5],
  ["III.3", 2.5],
  ["III.4", 2.5],
];
const SOFT_CRITERIA = ["II.1", "II.2", "II.3", "II.4", "III.1", "III.2", "III.3", "III.4"];
const EXTRA_TITLES: [string, string][] = [
  ["bao-cao-so-lieu", "Hỗ trợ phòng bạn tổng hợp số liệu báo cáo"],
  ["van-ban", "Nhận thêm việc soạn văn bản của đồng nghiệp đi công tác"],
];
const ADHOC_TITLE = "Báo cáo nhanh theo yêu cầu đột xuất của Ủy ban nhân dân tỉnh";
const JOINT = { people: ["dtlong", "tndlinh"], product: "hoi-thao", share: 0.5 };
const DEMO_STAFF = "ltpthao";
const RISKY = "ovtai";
const PASS = 50;
const NO_LIMIT = "9999-12-31";
export const PERSONNEL = PEOPLE.find((item) => item.roles.includes("kpi.to-chuc-can-bo"))!.username;
const RAISE = 4.5;

export const OPEN_APPEALS = `SELECT id, kpi.timer_variables(due_on) ->> 'overdue_at' AS overdue_at FROM kpi.appeals WHERE status = 'open' ORDER BY id`;

export const CLOSED_PERIODS = "SELECT id FROM kpi.periods WHERE status = 'closed' ORDER BY due_from";

export const DECIDED_FORMS = `SELECT results.period_id, results.official_id, NULL::integer AS year, decider.user_id
FROM kpi.current_results AS results
JOIN kpi.result_revisions AS revisions ON revisions.id = results.revision_id
JOIN kpi.officials AS decider ON decider.id = revisions.decided_by
UNION ALL
SELECT NULL, ratings.official_id, ratings.year, decider.user_id
FROM kpi.annual_ratings AS ratings
JOIN kpi.officials AS decider ON decider.id = ratings.decided_by
WHERE ratings.version = (SELECT max(later.version) FROM kpi.annual_ratings AS later WHERE later.official_id = ratings.official_id AND later.year = ratings.year)
ORDER BY 1, 2, 3`;

export const HAS_DATA = [
  "units",
  "job_positions",
  "officials",
  "catalogs",
  "periods",
  "absences",
  "rating_conditions",
  "org_ratings",
  "annual_ratings",
  "appeals",
]
  .map((table) => `EXISTS (SELECT FROM kpi.${table})`)
  .join(" OR ");

export class Random {
  private state: number;

  constructor(seed: string) {
    let hash = 2166136261;
    for (const char of seed) {
      hash ^= char.codePointAt(0)!;
      hash = Math.imul(hash, 16777619);
    }
    this.state = hash >>> 0;
  }

  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let value = this.state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  }

  int(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  chance(probability: number): boolean {
    return this.next() < probability;
  }

  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)]!;
  }

  shuffle<T>(items: T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [copy[i], copy[j]] = [copy[j]!, copy[i]!];
    }
    return copy;
  }
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function toTime(day: string): number {
  return Date.parse(`${day}T00:00:00Z`);
}

function toDay(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

export function addDays(day: string, days: number): string {
  return toDay(toTime(day) + days * DAY);
}

function daysBetween(later: string, earlier: string): number {
  return Math.round((toTime(later) - toTime(earlier)) / DAY);
}

function earliest(a: string, b: string): string {
  return a < b ? a : b;
}

function latest(a: string, b: string): string {
  return a > b ? a : b;
}

export function isWorkingDay(day: string, calendar: Calendar): boolean {
  const kind = calendar.get(day);
  if (kind) {
    return kind === "workday";
  }
  const weekday = new Date(toTime(day)).getUTCDay();
  return weekday !== 0 && weekday !== 6;
}

export function nextWorkingDay(day: string, calendar: Calendar): string {
  let result = addDays(day, 1);
  while (!isWorkingDay(result, calendar)) {
    result = addDays(result, 1);
  }
  return result;
}

function previousWorkingDay(day: string, calendar: Calendar): string {
  let result = addDays(day, -1);
  while (!isWorkingDay(result, calendar)) {
    result = addDays(result, -1);
  }
  return result;
}

function workingDays(from: string, to: string, calendar: Calendar): string[] {
  const days: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    if (isWorkingDay(day, calendar)) {
      days.push(day);
    }
  }
  return days;
}

export function bounds(year: number, number: number, yearEndDay: number): Period {
  const end = pad(Math.min(yearEndDay, 31));
  const from = number === 1 ? addDays(`${year - 1}-12-${end}`, 1) : `${year}-${pad(number)}-01`;
  const to = number === 12 ? `${year}-12-${end}` : toDay(Date.UTC(year, number, 0));
  return { year, number, from, to };
}

export function periodOf(day: string, yearEndDay: number): { year: number; number: number } {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  return month === 12 && date > yearEndDay ? { year: year + 1, number: 1 } : { year, number: month };
}

export function label(period: Period): string {
  return `${period.number}/${period.year}`;
}

export function closingLines(period: Period, blockers: string[]): string[] {
  if (blockers.length === 0) {
    return [`- Tháng ${label(period)} đủ điều kiện để tổng hợp và khóa kết quả.`];
  }
  return [
    `- Tháng ${label(period)} chưa tổng hợp và khóa được kết quả vì còn ${blockers.length} việc chưa xong:`,
    ...blockers.slice(0, 5).map((message) => `  - ${message}.`),
    ...(blockers.length > 5 ? [`  - Và ${blockers.length - 5} việc khác.`] : []),
  ];
}

function key(period: Period): string {
  return `${period.year}-${pad(period.number)}`;
}

function at(day: string, time: string): string {
  return `${day} ${time}:00+07`;
}

const ZONE = 7 * 3_600_000;

function toMoment(text: string): number {
  return Date.parse(`${text.replace(" ", "T")}:00`);
}

function fromMoment(time: number): string {
  return `${new Date(time + ZONE).toISOString().slice(0, 19).replace("T", " ")}+07`;
}

export function slug(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function templateOf(output: string): string {
  return TEMPLATES.find(([pattern]) => pattern.test(output))![1];
}

export function stageOf(task: Task): Stage {
  if (task.transferred) {
    return "transferred";
  }
  if (task.approvedAt) {
    return "approved";
  }
  if (task.unable) {
    return "unable";
  }
  return task.doneOn ? "submitted" : "open";
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function coefficientOf(product: Product): number {
  const standard = PRODUCTS.find((item) => item.standard)!;
  return round(product.points / standard.points, 1);
}

export function fullName(person: Pick<Account, "family" | "given">): string {
  return `${person.family} ${person.given}`;
}

export function person(username: string): Person {
  const found = PEOPLE.find((item) => item.username === username);
  if (!found) {
    throw new Error(`Không có công chức ${username} trong dữ liệu mẫu`);
  }
  return found;
}

function headOf(unit: string): Person {
  return PEOPLE.find((item) => item.unit === unit && item.rank === "head")!;
}

export function evaluatorOf(official: Person): string {
  if (official.rank === "head" && official.unit === AGENCY) {
    return SUPERIOR.username;
  }
  if (official.rank === "head") {
    return headOf(UNITS.find((unit) => unit.code === official.unit)!.parent!).username;
  }
  return headOf(official.unit).username;
}

function membersOf(official: Person): string[] {
  if (official.rank === "deputy") {
    return SUPERVISION.find(([deputy]) => deputy === official.username)?.[1] ?? [];
  }
  if (official.rank === "head") {
    const units = new Set([official.unit, ...UNITS.filter((unit) => unit.parent === official.unit).map((unit) => unit.code)]);
    return PEOPLE.filter((item) => item !== official && units.has(item.unit)).map((item) => item.username);
  }
  return [];
}

function depth(official: Person): number {
  if (official.rank === "staff") {
    return 0;
  }
  if (official.unit !== AGENCY) {
    return official.rank === "deputy" ? 1 : 2;
  }
  return official.rank === "deputy" ? 3 : 4;
}

function ratios(tasks: Task[]): [number, number, number] {
  let assigned = 0;
  let completed = 0;
  let onTime = 0;
  let quality = 0;
  for (const task of tasks) {
    const weight = task.coefficient * task.share;
    if (task.kind === "planned") {
      assigned += weight * task.quantity;
    }
    if (task.transferred || !task.approvedAt) {
      continue;
    }
    const done = weight * (task.done ?? 0);
    const late = task.delayExcuse ? 0 : Math.max(daysBetween(task.doneOn!, task.due), 0);
    completed += done;
    onTime += Math.max(done - late * RATE * done, 0);
    quality += task.qualityExcuse ? done : Math.max(done - task.rework * RATE * done, 0);
  }
  return [completed / assigned, quality / assigned, onTime / assigned];
}

export function total(tasks: Task[], general: number, leader?: [number, number, number]): number {
  const [a, b, c] = ratios(tasks);
  const rate = leader ? (a + b + c + leader[0] + leader[1] + leader[2]) / 6 : (a + b + c) / 3;
  return general + Math.min(rate * 70, 70);
}

class Builder {
  private readonly calendar: Calendar;
  private readonly sample: Sample;
  private readonly absent = new Set<string>();
  private readonly forced = new Set<Task>();

  constructor(options: Options) {
    this.calendar = options.calendar;
    const now = periodOf(options.today, options.yearEndDay);
    const current = bounds(now.year, now.number, options.yearEndDay);
    const last = now.number === 1 ? { year: now.year - 1, number: 12 } : { year: now.year, number: now.number - 1 };
    const history: Period[] = [];
    for (let number = 1; number <= last.number; number++) {
      history.push(bounds(last.year, number, options.yearEndDay));
    }
    const hired = toDay(Date.UTC(now.year, now.number - 5, 1));
    this.sample = {
      today: options.today,
      history,
      closed: history.slice(0, -1),
      pending: history.at(-1)!,
      current,
      approvedYears: [...new Set([...history, current].map((period) => period.year))].sort((a, b) => a - b),
      draftYear: current.year + 1,
      catalogReviews: [],
      people: PEOPLE.map((item) => ({ ...item, startedOn: item.startedOn || hired })),
      tasks: [],
      forms: [],
      assessments: [],
      absences: [],
      conditions: [],
      ratings: [],
      appeals: [],
      actions: [],
      proposals: [],
      logs: [],
      totals: new Map(),
      cases: [],
    };
  }

  build(): Sample {
    const sample = this.sample;
    const year = sample.pending.year;
    const sick = this.fromEnd(3);
    const unpaid = this.fromEnd(5);
    this.absence("lthnhung", year, [1, 2, 3], "maternity");
    if (sick) {
      this.absence("lvsang", sick.year, [sick.number], "sick");
    }
    if (unpaid) {
      this.absence("tvloc", unpaid.year, [unpaid.number], "unpaid");
    }
    for (const [unit, level] of ORG_RATINGS) {
      sample.ratings.push({ unit, year, level });
    }
    this.catalogs();
    sample.conditions.push({
      official: "tbnam",
      year,
      decidedOn: this.workday((this.fromEnd(3) ?? sample.pending).from, 18),
      note: TEXTS.discipline,
    });
    for (const period of sample.history) {
      this.month(period);
    }
    this.progress(sample.current);
    this.cannot(sample.current);
    this.propose(sample.current);
    this.drafts(sample.current);
    this.risk(sample.current);
    sample.tasks.forEach((task, index) => {
      task.id = index + 1;
    });
    this.history();
    this.diary(sample.current);
    this.appeals();
    this.annual();
    this.describe(year, sick, unpaid);
    return sample;
  }

  private fromEnd(offset: number): Period | undefined {
    const closed = this.sample.closed;
    return closed.length >= offset ? closed[closed.length - offset] : undefined;
  }

  private startOf(username: string): string {
    return this.sample.people.find((item) => item.username === username)!.startedOn;
  }

  private workday(from: string, days: number): string {
    let day = addDays(from, days);
    while (!isWorkingDay(day, this.calendar)) {
      day = addDays(day, 1);
    }
    return day;
  }

  private catalogs(): void {
    const sample = this.sample;
    for (const year of sample.approvedYears) {
      const submitted = this.workday(`${year - 1}-12-01`, 0);
      sample.catalogReviews.push(
        { year, action: "submit", actor: PERSONNEL, at: at(submitted, "10:00") },
        { year, action: "approve", actor: SUPERIOR.username, at: at(this.workday(submitted, 3), "09:00") },
      );
    }
    const days: string[] = [];
    for (let day = sample.today; days.length < 6; ) {
      day = previousWorkingDay(day, this.calendar);
      days.push(day);
    }
    sample.catalogReviews.push(
      { year: sample.draftYear, action: "submit", actor: PERSONNEL, at: at(days[5]!, "10:00") },
      { year: sample.draftYear, action: "return", actor: SUPERIOR.username, at: at(days[3]!, "15:30"), reason: TEXTS.catalogReturn },
      { year: sample.draftYear, action: "submit", actor: PERSONNEL, at: at(days[0]!, "09:30") },
    );
  }

  private absence(official: string, year: number, months: number[], reason: "maternity" | "sick" | "unpaid"): void {
    for (const month of months) {
      this.sample.absences.push({ official, year, month, reason, note: TEXTS.absences[reason] });
      this.absent.add(`${official}:${year}-${pad(month)}`);
    }
  }

  private present(official: Person, period: Period): boolean {
    return this.startOf(official.username) <= period.to && !this.absent.has(`${official.username}:${key(period)}`);
  }

  private draw(official: Person, period: Period, random: Random, limit: string, force: { extra?: boolean; adhoc?: boolean } = {}): Task[] {
    const tasks: Task[] = [];
    const startedOn = this.startOf(official.username);
    const days = workingDays(latest(period.from, startedOn), period.to, this.calendar);
    const evaluator = evaluatorOf(official);
    const add = (product: string, quantity: number, kind: Task["kind"], share = 1, title?: string): void => {
      const due = random.pick(days);
      const catalog = PRODUCTS.find((item) => item.key === product);
      const extra = EXTRA_WORK.find((item) => item.key === product);
      const assigned = latest(earliest(addDays(due, -random.int(5, 14)), addDays(limit, -1)), startedOn);
      const task: Task = {
        id: 0,
        official: official.username,
        period,
        basis: catalog ? "catalog" : extra!.basis,
        title: title ?? random.pick(catalog?.titles ?? extra!.titles),
        output: catalog?.output ?? extra!.output,
        coefficient: 1,
        share,
        kind,
        quantity,
        due,
        assigner: evaluator,
        assignedAt: at(earliest(assigned, due), "08:00"),
        transferred: false,
        rework: 0,
      };
      if (catalog) {
        task.task = catalog.task;
        task.coefficient = coefficientOf(catalog);
      } else if (extra!.basis === "hours") {
        task.hours = random.int(extra!.hours![0], extra!.hours![1]);
        task.coefficient = Math.max(round(task.hours / STANDARD_HOURS, 1), 0.1);
      } else {
        task.coefficient = extra!.coefficient!;
      }
      if (share < 1 && !title) {
        task.title = `${task.title}: phần việc trong tháng`;
      }
      tasks.push(task);
    };
    for (const work of official.work) {
      if (work.chance === undefined || random.chance(work.chance)) {
        add(work.product, work.share ? 1 : random.int(work.min ?? 1, work.max ?? 1), "planned", work.share ?? 1);
      }
    }
    if (!tasks.some((task) => task.kind === "planned")) {
      const work = official.work[0]!;
      add(work.product, work.share ? 1 : (work.max ?? 1), "planned", work.share ?? 1);
    }
    if (JOINT.people.includes(official.username) && period.number % 3 === 2) {
      const product = PRODUCTS.find((item) => item.key === JOINT.product)!;
      add(JOINT.product, 1, "planned", JOINT.share, `${product.titles[0]} (làm chung)`);
    }
    if (random.chance(0.15) || force.extra) {
      const [product, title] = random.pick(EXTRA_TITLES);
      add(product, product === "van-ban" ? random.int(2, 3) : 1, "extra", 1, title);
    }
    if (random.chance(0.1) || force.adhoc) {
      add("bao-cao-so-lieu", 1, "adhoc", 1, ADHOC_TITLE);
    }
    return tasks;
  }

  private complete(task: Task, random: Random, limit: string): void {
    let doneOn = task.due;
    for (let i = random.int(0, 2); i > 0; i--) {
      doneOn = previousWorkingDay(doneOn, this.calendar);
    }
    doneOn = earliest(latest(doneOn, task.assignedAt.slice(0, 10)), limit);
    task.done = task.quantity;
    task.doneOn = doneOn;
    task.approver = task.assigner;
    task.approvedAt = at(earliest(nextWorkingDay(doneOn, this.calendar), limit), "15:30");
  }

  private late(task: Task, limit: string): boolean {
    const days = Math.max(daysBetween(task.doneOn!, task.due), 0) + 1;
    const doneOn = addDays(task.due, days);
    if (days > 3 || doneOn > limit) {
      return false;
    }
    task.doneOn = doneOn;
    task.approvedAt = at(earliest(nextWorkingDay(doneOn, this.calendar), limit), "15:30");
    return true;
  }

  private adjust(kind: Adjust, task: Task, limit: string): boolean {
    if (kind === "late") {
      return this.late(task, limit);
    }
    if (kind === "rework") {
      if (task.rework >= 2) {
        return false;
      }
      task.rework += 1;
      return true;
    }
    const step = task.quantity >= 10 ? Math.round(task.quantity / 10) : 1;
    if (task.quantity < 2 || task.done! - step < Math.ceil(task.quantity / 2)) {
      return false;
    }
    task.done = task.done! - step;
    return true;
  }

  private shape(plan: Plan, general: number, leader: [number, number, number] | undefined, limit: string, turn: number): boolean {
    const { person: official, random, tasks } = plan;
    const [low, high] = BANDS[official.profile];
    const base = official.rank === "staff" ? 0.3 : 0.8;
    const target = round(low + (high - low) * (base + (1 - base) * random.next()), 1);
    const steps = official.profile === "fair" ? FAIR_STEPS : STEPS[turn % STEPS.length]!;
    let value = total(tasks, general, leader);
    for (const [kind, most] of steps) {
      let used = 0;
      for (const task of random.shuffle(tasks.filter((item) => item.approvedAt && !item.transferred))) {
        if (used >= most) {
          break;
        }
        let touched = false;
        while (value > target) {
          const saved = { done: task.done, doneOn: task.doneOn, approvedAt: task.approvedAt, rework: task.rework };
          if (!this.adjust(kind, task, limit)) {
            break;
          }
          const next = total(tasks, general, leader);
          if (next < low) {
            Object.assign(task, saved);
            break;
          }
          value = next;
          touched = true;
        }
        if (touched) {
          used += 1;
        }
      }
    }
    return value <= high;
  }

  private excuse(plan: Plan, limit: string): void {
    const { person: official, random, tasks } = plan;
    const clean = tasks.filter((task) => task.approvedAt && !task.transferred && task.rework === 0 && task.doneOn! <= task.due);
    if (clean.length > 0 && random.chance(0.08)) {
      const task = random.pick(clean);
      const doneOn = addDays(task.due, 2);
      if (doneOn <= limit) {
        task.doneOn = doneOn;
        task.approvedAt = at(earliest(nextWorkingDay(doneOn, this.calendar), limit), "15:30");
        task.delayExcuse = random.pick(TEXTS.delayExcuses);
        task.excuser = evaluatorOf(official);
      }
    }
    if (clean.length > 0 && random.chance(0.05)) {
      const task = random.pick(clean);
      if (!task.delayExcuse) {
        task.rework = 1;
        task.qualityExcuse = random.pick(TEXTS.qualityExcuses);
        task.excuser = evaluatorOf(official);
      }
    }
  }

  private scores(general: number, random: Random, adjustments: Adjustment[]): Score[] {
    const values = new Map(CRITERIA);
    let sum = 30;
    while (sum > general) {
      const criterion = random.pick(SOFT_CRITERIA);
      const value = values.get(criterion)!;
      if (value > 1.5) {
        values.set(criterion, value - 0.5);
        sum -= 0.5;
      }
    }
    return CRITERIA.map(([criterion]) => {
      const self = values.get(criterion)!;
      const adjustment = adjustments.find((item) => item.criterion === criterion);
      return adjustment
        ? { criterion, self, confirmed: Math.max(self - adjustment.amount, 0), reason: adjustment.reason }
        : { criterion, self, confirmed: self };
    });
  }

  private transfer(plans: Map<string, Plan>, from: string, to: string, limit: string): void {
    const giver = plans.get(from);
    const receiver = plans.get(to);
    const planned = giver?.tasks.filter((task) => task.kind === "planned") ?? [];
    if (!giver || !receiver || planned.length < 2) {
      return;
    }
    const task = planned.reduce((a, b) => (a.coefficient * a.share * a.quantity <= b.coefficient * b.share * b.quantity ? a : b));
    const copy: Task = {
      ...task,
      official: to,
      kind: "extra",
      from,
      assigner: evaluatorOf(receiver.person),
      assignedAt: at(task.assignedAt.slice(0, 10), "10:00"),
      origin: task,
    };
    Object.assign(task, { transferred: true, done: undefined, doneOn: undefined, approver: undefined, approvedAt: undefined });
    this.complete(copy, receiver.random, limit);
    receiver.tasks.push(copy);
  }

  private month(period: Period): void {
    const sample = this.sample;
    const limit = period === sample.pending ? addDays(sample.today, -1) : NO_LIMIT;
    const weak = period === this.fromEnd(1);
    const plans = new Map<string, Plan>();
    for (const official of PEOPLE) {
      if (!this.present(official, period)) {
        continue;
      }
      const random = new Random(`${key(period)}:${official.username}`);
      const tasks = this.draw(official, period, random, limit);
      for (const task of tasks) {
        this.complete(task, random, limit);
      }
      plans.set(official.username, { person: official, random, tasks });
    }
    if (period === this.fromEnd(2)) {
      this.transfer(plans, "qtmduyen", "ltpthao", limit);
      const report = plans.get("cnhan")?.tasks.find((task) => task.task === PRODUCTS.find((item) => item.key === "bao-cao-so-lieu")!.task);
      if (report) {
        this.late(report, limit);
        this.late(report, limit);
      }
    }
    const struggling = weak ? plans.get("ovtai") : undefined;
    if (struggling) {
      struggling.tasks = struggling.tasks.filter((task) => task.kind === "planned");
      for (const task of struggling.tasks) {
        task.done = task.quantity === 1 ? 0.5 : Math.floor(task.quantity / 2);
        task.rework = 1;
        task.doneOn = addDays(task.due, 3);
        task.approvedAt = at(nextWorkingDay(task.doneOn, this.calendar), "15:30");
      }
    }
    const totals = new Map<string, number>();
    const scores = new Map<string, Score[]>();
    for (const plan of [...plans.values()].sort((a, b) => depth(a.person) - depth(b.person))) {
      const { person: official, random, tasks } = plan;
      const [low, high] = GENERAL[official.profile];
      const self = plan === struggling ? 24 : low + 0.5 * random.int(0, Math.round((high - low) * 2));
      const adjustments =
        plan === struggling ? TEXTS.weakAdjustments : official.profile !== "excellent" && random.chance(0.12) ? [random.pick(TEXTS.adjustments)] : [];
      const own = this.scores(self, random, adjustments);
      const general = own.reduce((sum, score) => sum + score.confirmed!, 0);
      let leader: [number, number, number] | undefined;
      if (official.rank !== "staff") {
        const below = membersOf(official).some((member) => (totals.get(member) ?? 100) < 50);
        const organizing = weak && official.username === "cmtri";
        const unity = period === this.fromEnd(4) && official.username === "ntlanh";
        leader = [below ? 0.5 : 1, organizing ? 0.5 : 1, unity ? 0.5 : 1];
        sample.assessments.push({
          official: official.username,
          period,
          organizing: organizing ? TEXTS.organizing : undefined,
          unity: unity ? TEXTS.unity : undefined,
          assessor: evaluatorOf(official),
        });
      }
      if (plan !== struggling) {
        const snapshot = tasks.map((task) => ({ ...task }));
        const turn = PEOPLE.indexOf(official) + period.number;
        if (!this.shape(plan, general, leader, limit, turn)) {
          plan.tasks = snapshot.filter((task) => task.kind === "planned" || task.from);
          this.shape(plan, general, leader, limit, turn);
        }
        this.excuse(plan, limit);
      }
      totals.set(official.username, total(plan.tasks, general, leader));
      scores.set(official.username, own);
    }
    sample.totals.set(key(period), totals);
    const director = plans.get(headOf(AGENCY).username);
    if (period === sample.pending && director) {
      sample.held = this.hold(director.tasks);
    }
    const confirmedOn = new Map<string, string | undefined>();
    const forms = new Map<string, Form>();
    for (const plan of [...plans.values()].sort((a, b) => depth(a.person) - depth(b.person))) {
      const official = plan.person;
      const random = new Random(`${key(period)}:${official.username}:form`);
      const texts = plan === struggling ? "weak" : official.profile;
      const submitted = earliest(this.workday(period.to, random.int(1, 3)), limit);
      let confirmed: string | undefined = earliest(this.workday(submitted, random.int(1, 2)), limit);
      for (const member of membersOf(official).filter((name) => plans.has(name))) {
        const day = confirmedOn.get(member);
        confirmed = day === undefined || confirmed === undefined ? undefined : latest(confirmed, day);
      }
      if ((confirmed !== undefined && confirmed <= period.to) || (sample.held && plan.tasks.includes(sample.held))) {
        confirmed = undefined;
      }
      confirmedOn.set(official.username, confirmed);
      forms.set(official.username, {
        official: official.username,
        period,
        strengths: random.pick(TEXTS.strengths[texts]),
        weaknesses: random.pick(TEXTS.weaknesses[texts]),
        submittedAt: at(submitted, "09:00"),
        comment: random.pick(TEXTS.comments[texts]),
        confirmer: evaluatorOf(official),
        confirmedAt: confirmed === undefined ? undefined : at(confirmed, `16:${pad(depth(official) * 10)}`),
        scores: confirmed === undefined ? scores.get(official.username)!.map(({ criterion, self }) => ({ criterion, self })) : scores.get(official.username)!,
      });
    }
    for (const plan of plans.values()) {
      sample.tasks.push(...plan.tasks);
      sample.forms.push(forms.get(plan.person.username)!);
    }
  }

  private hold(tasks: Task[]): Task | undefined {
    const task = tasks
      .filter((item) => item.approvedAt && !item.transferred)
      .reduce<Task | undefined>((last, item) => (last && last.doneOn! > item.doneOn! ? last : item), undefined);
    if (task) {
      for (const field of ["approver", "approvedAt", "delayExcuse", "qualityExcuse", "excuser"] as const) {
        delete task[field];
      }
    }
    return task;
  }

  private progress(period: Period): void {
    const sample = this.sample;
    const today = sample.today;
    const yesterday = addDays(today, -1);
    const ahead = workingDays(addDays(today, 1), period.to, this.calendar);
    const plans = new Map<string, Plan>();
    for (const official of PEOPLE) {
      if (!this.present(official, period)) {
        continue;
      }
      const random = new Random(`${key(period)}:${official.username}`);
      const username = official.username;
      const tasks = this.draw(official, period, random, today, { extra: username === "tqhuy", adhoc: username === "cnhan" });
      const risky = username === RISKY;
      const kept = new Set<Task>();
      const planned = tasks.filter((task) => task.kind === "planned");
      if (username === "hdkhoa" && ahead.length > 0) {
        planned[0]!.due = ahead[0]!;
        kept.add(planned[0]!);
      }
      if (username === "pttxuan" && ahead.length > 0) {
        planned.at(-1)!.due = ahead.at(-1)!;
        kept.add(planned.at(-1)!);
      }
      const behind = workingDays(period.from, yesterday, this.calendar);
      if (risky && behind.length > 0 && !planned.some((task) => task.due < yesterday)) {
        planned[0]!.due = behind[0]!;
        planned[0]!.assignedAt = at(earliest(planned[0]!.assignedAt.slice(0, 10), addDays(behind[0]!, -5)), "08:00");
      }
      kept.forEach((task) => this.forced.add(task));
      for (const task of tasks) {
        if (kept.has(task)) {
          continue;
        }
        const roll = random.next();
        const assigned = task.assignedAt.slice(0, 10);
        if (task.due < today) {
          if (risky) {
            task.rework = roll < 0.4 ? 1 : 0;
          } else if (roll < 0.55) {
            this.complete(task, random, yesterday);
          } else if (roll < 0.68) {
            this.complete(task, random, yesterday);
            this.late(task, yesterday);
          } else if (roll < 0.82) {
            this.complete(task, random, yesterday);
            delete task.approver;
            delete task.approvedAt;
          } else if (roll < 0.9) {
            task.rework = 1;
          }
        } else if (risky) {
          continue;
        } else if (assigned < yesterday && roll < 0.1) {
          this.complete(task, random, yesterday);
        } else if (assigned < yesterday && roll < 0.16) {
          this.complete(task, random, yesterday);
          delete task.approver;
          delete task.approvedAt;
        }
      }
      const past = tasks.filter((task) => task.due < today && !kept.has(task));
      const reset = (task: Task): void => {
        Object.assign(task, { done: undefined, doneOn: undefined, approver: undefined, approvedAt: undefined, rework: 0 });
      };
      if (risky && past.length > 0) {
        reset(past[0]!);
      }
      if (risky && past.length > 1) {
        reset(past[1]!);
        past[1]!.rework = 1;
      }
      if (username === "ltpthao" && past.length > 0) {
        const task = past.find((item) => item.approvedAt) ?? past[0]!;
        this.complete(task, random, yesterday);
        delete task.approver;
        delete task.approvedAt;
      }
      plans.set(username, { person: official, random, tasks });
    }
    const giver = plans.get("pttxuan");
    const receiver = plans.get("hdkhoa");
    const open = ahead.length > 0 ? giver?.tasks.filter((task) => task.kind === "planned").at(-1) : undefined;
    if (open && receiver) {
      receiver.tasks.push({
        ...open,
        official: "hdkhoa",
        kind: "extra",
        from: "pttxuan",
        assigner: evaluatorOf(receiver.person),
        assignedAt: at(open.assignedAt.slice(0, 10), "10:00"),
        origin: open,
      });
      open.transferred = true;
    }
    for (const plan of plans.values()) {
      sample.tasks.push(...plan.tasks);
    }
  }

  private cannot(period: Period): void {
    const sample = this.sample;
    const mine = sample.tasks.filter((task) => task.period === period && task.official === "qtmduyen" && task.kind === "planned");
    const task = mine.find((item) => stageOf(item) === "open" && item.rework === 0) ?? mine.at(-1);
    if (!task) {
      return;
    }
    Object.assign(task, { done: undefined, doneOn: undefined, approver: undefined, approvedAt: undefined, rework: 0 });
    delete task.delayExcuse;
    delete task.qualityExcuse;
    delete task.excuser;
    task.unable = TEXTS.unable;
    task.unableAt = at(latest(previousWorkingDay(sample.today, this.calendar), task.assignedAt.slice(0, 10)), "10:00");
  }

  private propose(period: Period): void {
    const sample = this.sample;
    const last = previousWorkingDay(sample.today, this.calendar);
    const ahead = workingDays(addDays(sample.today, 1), period.to, this.calendar);
    for (const spec of REQUESTS) {
      const official = person(spec.official);
      if (!this.present(official, period)) {
        continue;
      }
      const base = { id: sample.proposals.length + 1, official: spec.official, period, reason: spec.reason, reviewer: evaluatorOf(official) };
      if (spec.status === "accepted") {
        const task = sample.tasks.find((item) => item.period === period && item.official === spec.official && item.kind === "adhoc");
        if (task) {
          sample.proposals.push({
            ...base,
            task: task.task,
            coefficient: task.task ? undefined : task.coefficient,
            title: task.title,
            output: task.output,
            quantity: task.quantity,
            due: task.due,
            status: "accepted",
            createdAt: at(previousWorkingDay(task.assignedAt.slice(0, 10), this.calendar), "15:00"),
            decidedAt: task.assignedAt,
            accepted: task,
          });
        }
        continue;
      }
      const product = PRODUCTS.find((item) => item.key === spec.product);
      const due = ahead[Math.min(spec.status === "pending" ? 3 : 2, ahead.length - 1)] ?? period.to;
      sample.proposals.push({
        ...base,
        task: product?.task,
        coefficient: product ? undefined : spec.coefficient,
        title: spec.title!,
        output: product?.output ?? spec.output!,
        quantity: spec.quantity!,
        due,
        status: spec.status,
        createdAt:
          spec.status === "pending" ? at(last, base.id % 2 === 0 ? "16:30" : "16:00") : at(previousWorkingDay(last, this.calendar), "09:30"),
        decidedAt: spec.status === "rejected" ? at(last, "10:00") : undefined,
        decision: spec.decision,
      });
    }
  }

  private projected(official: Person, tasks: Task[]): number | undefined {
    const today = this.sample.today;
    const counted = tasks.filter((task) => {
      const stage = stageOf(task);
      return stage === "approved" || stage === "transferred" || ((stage === "open" || stage === "unable") && task.due < today);
    });
    if (!counted.some((task) => task.kind === "planned")) {
      return undefined;
    }
    const form = this.sample.forms.find((item) => item.period === tasks[0]!.period && item.official === official.username);
    const general = form && form.scores.length === CRITERIA.length ? form.scores.reduce((sum, score) => sum + (score.confirmed ?? score.self), 0) : 30;
    return total(counted, general, official.rank === "staff" ? undefined : [1, 1, 1]);
  }

  private risk(period: Period): void {
    const sample = this.sample;
    const yesterday = addDays(sample.today, -1);
    for (const official of PEOPLE.filter((item) => this.present(item, period))) {
      const tasks = sample.tasks.filter((task) => task.period === period && task.official === official.username);
      if (official.username === RISKY) {
        sample.risk = (this.projected(official, tasks) ?? PASS) < PASS ? RISKY : undefined;
        continue;
      }
      const random = new Random(`${key(period)}:${official.username}:risk`);
      const open = tasks
        .filter((task) => stageOf(task) === "open" && task.kind === "planned" && !this.forced.has(task) && task.assignedAt.slice(0, 10) < sample.today)
        .sort((a, b) => a.due.localeCompare(b.due));
      for (const task of open) {
        if ((this.projected(official, tasks) ?? PASS) >= PASS) {
          break;
        }
        this.complete(task, random, yesterday);
      }
    }
  }

  private drafts(period: Period): void {
    const sample = this.sample;
    PEOPLE.filter((official) => this.present(official, period)).forEach((official, index) => {
      const step = official.username === DEMO_STAFF ? 0 : (index + period.number) % 3;
      if (step === 0) {
        return;
      }
      const random = new Random(`${key(period)}:${official.username}:draft`);
      const [low, high] = GENERAL[official.profile];
      const scores = this.scores(low + 0.5 * random.int(0, Math.round((high - low) * 2)), random, []).map(({ criterion, self }) => ({ criterion, self }));
      sample.forms.push({
        official: official.username,
        period,
        strengths: random.pick(TEXTS.strengths[official.profile]),
        weaknesses: step === 2 ? random.pick(TEXTS.weaknesses[official.profile]) : undefined,
        scores: step === 2 ? scores : scores.slice(0, random.int(3, 7)),
      });
    });
  }

  private timeline(task: Task, finish: string): { reports: string[]; reviews: string[] } {
    const cycles = task.rework;
    const days: string[] = [];
    let day = finish.slice(0, 10);
    if (task.doneOn) {
      day = previousWorkingDay(day, this.calendar);
    } else if (!isWorkingDay(day, this.calendar)) {
      day = previousWorkingDay(day, this.calendar);
    }
    for (let i = 0; i < cycles; i++) {
      days.unshift(day);
      day = previousWorkingDay(day, this.calendar);
    }
    const start = toMoment(task.assignedAt);
    if (days.length === 0 || toMoment(at(days[0]!, "09:00")) > start) {
      return { reports: days.map((item) => at(item, "09:00")), reviews: days.map((item) => at(item, "15:00")) };
    }
    const first = start + 30 * 60_000;
    const step = (toMoment(finish) - first) / (2 * cycles + 1);
    const moments = Array.from({ length: 2 * cycles }, (_, k) => fromMoment(Math.round((first + step * (k + 1)) / 1000) * 1000));
    return { reports: moments.filter((_, k) => k % 2 === 0), reviews: moments.filter((_, k) => k % 2 === 1) };
  }

  private history(): void {
    const sample = this.sample;
    const withFiles = new Set([sample.pending, sample.current]);
    const yesterday = addDays(sample.today, -1);
    const copies = new Map(sample.tasks.filter((task) => task.origin).map((task) => [task.origin!, task]));
    for (const task of sample.tasks) {
      const reviewer = task.assigner;
      const random = new Random(`${key(task.period)}:${task.id}:history`);
      const report = (moment: string, round: number): void => {
        const upload = withFiles.has(task.period)
          ? {
              key: `${task.id}-${round}`,
              owner: task.official,
              reviewer,
              name: `${slug(task.output)}-cong-viec-${task.id}${round > 0 ? `-lan-${round + 1}` : ""}.pdf`,
              template: templateOf(task.output),
            }
          : undefined;
        sample.actions.push({ task, kind: "report", actor: task.official, at: moment, done: task.done ?? task.quantity, upload });
      };
      if (task.transferred) {
        const day = task.assignedAt.slice(0, 10);
        sample.actions.push(
          { task, kind: "unable", actor: task.official, at: at(day, "09:00"), reason: TEXTS.transferUnable },
          { task, kind: "handle", actor: reviewer, at: at(day, "10:00"), outcome: "transfer", receiver: copies.get(task)?.official, reason: TEXTS.transferNote },
        );
        continue;
      }
      if (task.unable) {
        sample.actions.push({ task, kind: "unable", actor: task.official, at: task.unableAt!, reason: task.unable });
        continue;
      }
      if (!task.doneOn && task.rework === 0) {
        continue;
      }
      const finish = task.doneOn ? at(task.doneOn, "11:00") : at(earliest(task.due, yesterday), "16:00");
      const { reports, reviews } = this.timeline(task, finish);
      reports.forEach((moment, round) => {
        report(moment, round);
        sample.actions.push({ task, kind: "review", actor: reviewer, at: reviews[round]!, outcome: "rework", reason: random.pick(TEXTS.reworks) });
      });
      if (!task.doneOn) {
        continue;
      }
      report(finish, task.rework);
      if (task.approvedAt) {
        sample.actions.push({
          task,
          kind: "review",
          actor: reviewer,
          at: task.approvedAt,
          outcome: "approve",
          reason: random.chance(0.3) ? random.pick(TEXTS.approvals) : undefined,
          delayExcuse: task.delayExcuse,
          qualityExcuse: task.qualityExcuse,
        });
      }
    }
    for (const proposal of sample.proposals.filter((item) => item.decidedAt)) {
      sample.actions.push({
        proposal,
        kind: "decide",
        actor: proposal.reviewer,
        at: proposal.decidedAt!,
        outcome: proposal.status === "accepted" ? "accept" : "reject",
        reason: proposal.decision,
      });
    }
  }

  private diary(period: Period): void {
    const sample = this.sample;
    const yesterday = addDays(sample.today, -1);
    const used = new Map<string, number>();
    for (const task of sample.tasks.filter((item) => item.period === period && !item.transferred)) {
      const last = earliest(task.doneOn ?? task.unableAt?.slice(0, 10) ?? yesterday, yesterday);
      const days = workingDays(task.assignedAt.slice(0, 10), last, this.calendar);
      if (days.length === 0) {
        continue;
      }
      const random = new Random(`${task.id}:diary`);
      const count = Math.min(days.length, random.int(1, 3));
      const picked = [...new Set(count === 1 ? [days.at(-1)!] : [days[0]!, ...(count === 3 ? [days[Math.floor(days.length / 2)]!] : []), days.at(-1)!])];
      picked.forEach((day, index) => {
        const phase = index === picked.length - 1 && task.doneOn ? "end" : index === 0 && picked.length > 1 ? "start" : "middle";
        const hours = random.int(2, 8) / 2;
        const slot = `${task.official}:${day}`;
        if ((used.get(slot) ?? 0) + hours > 8) {
          return;
        }
        used.set(slot, (used.get(slot) ?? 0) + hours);
        sample.logs.push({ task, day, hours, content: random.pick(TEXTS.logs[phase]), at: at(day, "17:00") });
      });
    }
  }

  private appeals(): void {
    const sample = this.sample;
    const recent = this.fromEnd(1);
    const older = this.fromEnd(2);
    if (!recent || !older) {
      return;
    }
    let inTime = sample.today;
    let overdue = sample.today;
    for (let i = 0; i < 10; i++) {
      overdue = previousWorkingDay(overdue, this.calendar);
      if (i < 2) {
        inTime = overdue;
      }
    }
    const rejected = this.workday(older.to, 3);
    sample.appeals.push(
      {
        official: "cnhan",
        period: older,
        content: TEXTS.appeals.rejected,
        receivedOn: rejected,
        response: TEXTS.appeals.rejectedReply,
        responder: evaluatorOf(person("cnhan")),
        respondedAt: at(this.workday(rejected, 2), "15:00"),
      },
      { official: "ovtai", period: recent, content: TEXTS.appeals.weak, receivedOn: latest(inTime, addDays(recent.to, 1)) },
      { official: "qtmduyen", period: older, content: TEXTS.appeals.overdue, receivedOn: latest(overdue, addDays(older.to, 1)) },
    );
    const earlier = this.fromEnd(3);
    if (earlier) {
      const received = this.workday(earlier.to, 4);
      sample.appeals.push({
        official: DEMO_STAFF,
        period: earlier,
        content: TEXTS.appeals.accepted,
        receivedOn: received,
        response: TEXTS.appeals.acceptedReply,
        responder: evaluatorOf(person(DEMO_STAFF)),
        respondedAt: at(this.workday(received, 3), "10:30"),
        raise: RAISE,
      });
    }
  }

  private annual(): void {
    const sample = this.sample;
    const year = sample.pending.year;
    if (sample.closed.filter((period) => period.year === year).length < 6) {
      return;
    }
    const days: string[] = [];
    for (let day = sample.today; days.length < 4; ) {
      day = previousWorkingDay(day, this.calendar);
      days.push(day);
    }
    const random = new Random(`annual:${year}`);
    const director = headOf(AGENCY).username;
    const units = [...ANNUAL.decided, ...ANNUAL.proposed];
    const minutes = new Map(ANNUAL.minutes);
    const rated = sample.people.filter((item) => units.includes(item.unit) && item.username !== PERSONNEL);
    sample.annual = {
      year,
      forms: sample.people
        .filter((item) => !ANNUAL.withoutForm.includes(item.username))
        .map((item) => ({
          official: item.username,
          at: at(random.pick([days[3]!, days[2]!]), `${pad(random.int(8, 16))}:${pad(random.int(0, 11) * 5)}`),
        })),
      dossiers: rated.map((item) => ({
        official: item.username,
        unit: item.unit,
        proposal: ANNUAL.goodInstead.includes(item.username) ? "good" : "raw",
        at: at(days[1]!, "16:30"),
      })),
      decisions: rated.filter((item) => ANNUAL.decided.includes(item.unit)).map((item) => item.username),
      decisionDate: days[0]!,
      minutes: units.map((unit) => ({
        key: `minutes:${unit}`,
        owner: PERSONNEL,
        reviewer: director,
        name: `${minutes.get(unit)!}.pdf`,
        template: minutes.get(unit)!,
      })),
    };
  }

  private describe(year: number, sick: Period | undefined, unpaid: Period | undefined): void {
    const sample = this.sample;
    const cases = sample.cases;
    const name = (username: string): string => fullName(username === SUPERIOR.username ? SUPERIOR : person(username));
    const weak = this.fromEnd(1);
    if (weak) {
      cases.push(
        `${name("ovtai")} có kết quả tháng ${label(weak)} dưới 50 điểm. Trong tháng này, điểm d của Trưởng phòng ${name("cmtri")} và Giám đốc ${name("lqthinh")} còn 50%.`,
      );
    }
    cases.push(`${name("lthnhung")} nghỉ thai sản từ tháng 1 đến tháng 3/${year}.`);
    if (sick) {
      cases.push(`${name("lvsang")} nghỉ ốm cả tháng ${label(sick)}.`);
    }
    if (unpaid) {
      cases.push(`${name("tvloc")} nghỉ việc riêng không hưởng lương tháng ${label(unpaid)}.`);
    }
    cases.push(`${name("dgbao")} vào làm từ ngày ${this.startOf("dgbao").split("-").reverse().join("/")}.`);
    cases.push(`${name("tbnam")} bị kỷ luật khiển trách trong năm ${year}.`);
    const best = PEOPLE.filter((item) => item.rank === "staff" && item.profile === "excellent").map(fullName);
    cases.push(`${best.length} chuyên viên đạt từ 93 điểm trở lên ở mọi tháng: ${best.join(", ")}.`);
    const good = ORG_RATINGS.filter(([, level]) => level === "good").map(([code]) => UNITS.find((unit) => unit.code === code)!.name);
    cases.push(`Mức xếp loại năm ${year} của ${good.join(" và ")} là hoàn thành tốt nhiệm vụ. Các đơn vị còn lại hoàn thành xuất sắc nhiệm vụ.`);
    for (const task of sample.tasks.filter((item) => item.from)) {
      cases.push(`Tháng ${label(task.period)}, ${name(task.from!)} chuyển việc "${task.title}" cho ${name(task.official)}.`);
    }
    if (sample.risk) {
      cases.push(
        `Tháng ${label(sample.current)}, ${name(sample.risk)} có công việc quá hạn mà chưa có công việc nào được duyệt, nên điểm dự báo dưới ${PASS}. Khi quy trình báo quá hạn, ứng dụng báo nguy cơ này cho ${name(sample.risk)} và ${person(evaluatorOf(person(sample.risk))).title} ${name(evaluatorOf(person(sample.risk)))} trong ứng dụng.`,
      );
    }
    const held = sample.held;
    if (held) {
      cases.push(
        `Tháng ${label(held.period)} còn công việc số ${held.id} của Giám đốc ${name(held.official)} chờ ${SUPERIOR.title} ${MANAGING_BODY.name} ${name(held.assigner)} duyệt và phiếu tháng của Giám đốc chờ người này xác nhận. Xử lý xong hai việc này thì tổ chức cán bộ tổng hợp và khóa được kết quả tháng.`,
      );
    }
    const unable = sample.tasks.find((item) => item.unable);
    if (unable) {
      cases.push(`${name(unable.official)} báo không làm được công việc số ${unable.id}, đang chờ ${name(unable.assigner)} xử lý.`);
    }
    const waiting = sample.proposals.filter((item) => item.status === "pending").map((item) => name(item.official));
    if (sample.proposals.length > 0) {
      cases.push(
        `Đề xuất công việc phát sinh: ${waiting.join(" và ")} có đề xuất chờ duyệt, một đề xuất đã được chấp nhận và một đề xuất bị từ chối.`,
      );
    }
    if (sample.annual) {
      const unitName = (code: string): string => UNITS.find((unit) => unit.code === code)!.name;
      cases.push(
        `Xếp loại năm ${sample.annual.year}: ${ANNUAL.decided.map(unitName).join(" và ")} đã họp, tổ chức cán bộ đã đề xuất và Giám đốc đã ký Quyết định số ${ANNUAL.decision}. ${ANNUAL.proposed.map(unitName).join(" và ")} đã họp và đã có đề xuất, chờ Giám đốc quyết định. Trong đó ${name("katuan")} được đề xuất hoàn thành xuất sắc nhiệm vụ, nhưng nhóm chuyên viên đã đủ số người xuất sắc tối đa theo tỷ lệ 20% ở khoản 5 Điều 20, nên quyết định mức xuất sắc bị chặn. Các đơn vị khác mới có phiếu tự xếp loại. ${ANNUAL.withoutForm.map(name).join(", ")} chưa lập phiếu.`,
      );
    }
    const accepted = sample.appeals.find((item) => item.raise);
    if (accepted) {
      cases.push(
        `Có bốn kiến nghị về kết quả tháng. Kiến nghị của ${name("cnhan")} không được chấp nhận. Kiến nghị của ${name(accepted.official)} về tháng ${label(accepted.period)} được chấp nhận, điểm tiêu chí kết quả tăng ${String(RAISE).replace(".", ",")} điểm ở phiên bản 2 và phiên bản 1 vẫn được giữ. Kiến nghị của ${name("ovtai")} còn trong hạn giải quyết. Kiến nghị của ${name("qtmduyen")} đã quá hạn và đã được báo cho người giải quyết cùng lãnh đạo trực tiếp của người này.`,
      );
    } else if (sample.appeals.length > 0) {
      cases.push("Có ba kiến nghị: một đã được trả lời, một còn trong hạn giải quyết, một đã quá hạn.");
    }
  }
}

export function buildSample(options: Options): Sample {
  return new Builder(options).build();
}

export function uploadsOf(sample: Sample): Upload[] {
  return [...sample.actions.flatMap((action) => (action.upload ? [action.upload] : [])), ...(sample.annual?.minutes ?? [])];
}

export function startsOf(sample: Sample): Start[] {
  const steps: Partial<Record<Stage, Start["activity"]>> = { open: "work", submitted: "review", unable: "handle" };
  const starts: Start[] = [];
  for (const task of sample.tasks.filter((item) => item.period === sample.current || item.period === sample.pending)) {
    const activity = steps[stageOf(task)];
    if (activity) {
      starts.push({ activity, task, official: task.official, reviewer: task.assigner });
    }
  }
  for (const proposal of sample.proposals.filter((item) => item.status === "pending")) {
    starts.push({ activity: "decide", proposal, official: proposal.official, reviewer: proposal.reviewer });
  }
  return starts;
}

export function currentForms(sample: Sample): Record<"none" | "partial" | "complete", number> {
  const { current } = sample;
  const forms = sample.forms.filter((form) => form.period === current);
  const complete = forms.filter((form) => form.weaknesses !== undefined && form.scores.length === CRITERIA.length).length;
  const present = sample.people.filter(
    (item) =>
      item.startedOn <= current.to &&
      !sample.absences.some((absence) => absence.official === item.username && absence.year === current.year && absence.month === current.number),
  ).length;
  return { none: present - forms.length, partial: forms.length - complete, complete };
}

export function currentStates(sample: Sample): Record<"approved" | "waiting" | "rework" | "overdue" | "open" | "unable" | "transferred", number> {
  const states = { approved: 0, waiting: 0, rework: 0, overdue: 0, open: 0, unable: 0, transferred: 0 };
  for (const task of sample.tasks.filter((item) => item.period === sample.current)) {
    if (task.transferred) {
      states.transferred += 1;
    } else if (task.approvedAt) {
      states.approved += 1;
    } else if (task.unable) {
      states.unable += 1;
    } else if (task.doneOn) {
      states.waiting += 1;
    } else if (task.rework > 0) {
      states.rework += 1;
    } else if (task.due < sample.today) {
      states.overdue += 1;
    } else {
      states.open += 1;
    }
  }
  return states;
}

function literal(value: Value): string {
  if (value === null || value === undefined) {
    return "NULL";
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return `'${value.replaceAll("'", "''")}'`;
}

function values(rows: Value[][]): string {
  return rows.map((row) => `    (${row.map(literal).join(", ")})`).join(",\n");
}

function join(column: string): string {
  return `JOIN periods ON periods.kind = 'month' AND periods.year = v.year AND periods.number = v.number
JOIN officials ON officials.user_id = v.${column}`;
}

function catalogStates(sample: Sample, user: (username?: string) => string | null): string {
  const submitted = new Map<number, CatalogReview>();
  const approved = new Map<number, CatalogReview>();
  for (const review of sample.catalogReviews) {
    if (review.action === "submit") {
      submitted.set(review.year, review);
    } else if (review.action === "approve") {
      approved.set(review.year, review);
    }
  }
  return `UPDATE catalogs SET status = CASE WHEN v.approved_at IS NULL THEN 'submitted' ELSE 'approved' END,
    submitted_by = submitter.id, submitted_at = v.submitted_at::timestamptz, approved_by = v.approver, approved_at = v.approved_at::timestamptz
FROM (VALUES
${values([...submitted.values()].map((review) => [review.year, user(review.actor), review.at, user(approved.get(review.year)?.actor), approved.get(review.year)?.at]))}
) AS v (year, submitter, submitted_at, approver, approved_at)
JOIN officials AS submitter ON submitter.user_id = v.submitter
WHERE catalogs.year = v.year AND catalogs.status = 'draft';

INSERT INTO catalog_reviews (catalog_id, action, reason, acted_by, acted_at)
SELECT catalogs.id, v.action, v.reason, actor.id, v.acted_at::timestamptz
FROM (VALUES
${values(sample.catalogReviews.map((review) => [review.year, review.action, review.reason, user(review.actor), review.at]))}
) AS v (year, action, reason, actor, acted_at)
JOIN catalogs ON catalogs.year = v.year
JOIN officials AS actor ON actor.user_id = v.actor
ORDER BY v.acted_at::timestamptz;`;
}

function catalog(year: number, products: Product[]): string {
  const lines = [
    `INSERT INTO catalogs (year, name, standard_hours) VALUES (${year}, ${literal(`Danh mục sản phẩm năm ${year}`)}, ${STANDARD_HOURS});`,
    `INSERT INTO complexity_groups (catalog_id, level, max_points, description)
SELECT catalogs.id, v.level, v.max_points, v.description
FROM catalogs, (VALUES
${values(GROUPS.map(([level, max, description]) => [level, max, description]))}
) AS v (level, max_points, description)
WHERE catalogs.year = ${year} AND catalogs.status = 'draft';`,
    `INSERT INTO products (catalog_id, level, task, detail, output, points, is_standard)
SELECT catalogs.id, v.level, v.task, v.detail, v.output, v.points, v.is_standard
FROM catalogs, (VALUES
${values(products.map((product) => [product.level, product.task, product.detail, product.output, product.points, product.standard ?? false]))}
) AS v (level, task, detail, output, points, is_standard)
WHERE catalogs.year = ${year} AND catalogs.status = 'draft';`,
  ];
  return lines.join("\n");
}

function assignments(tasks: Task[], user: (username?: string) => string | null): string {
  const rows = values(
    tasks.map((task) => [
      task.id,
      task.period.year,
      task.period.number,
      user(task.official),
      task.basis,
      task.task,
      task.title,
      task.output,
      task.coefficient,
      task.share,
      task.hours,
      task.kind,
      task.quantity,
      task.due,
      user(task.assigner),
      task.assignedAt,
      task.transferred,
      task.origin?.id,
      task.done,
      task.doneOn,
      user(task.approver),
      task.approvedAt,
      task.rework,
      task.delayExcuse,
      task.qualityExcuse,
      user(task.excuser),
      stageOf(task),
    ]),
  );
  return `INSERT INTO assignments (id, period_id, official_id, basis, product_id, title, output, outside_reason, coefficient, share, hours,
    kind, quantity, due_on, assigned_by, assigned_at, transferred, transferred_from, completed_quantity, completed_on, approved_by,
    approved_at, rework_count, delay_excuse, delay_excused_by, quality_excuse, quality_excused_by, stage, reviewer_id, opened_at)
OVERRIDING SYSTEM VALUE
SELECT v.id, periods.id, officials.id, v.basis, products.id, v.title, v.output,
    CASE WHEN v.basis = 'outside' THEN ${literal(TEXTS.outsideReason)} END, v.coefficient::numeric, v.share::numeric, v.hours::numeric,
    v.kind, v.quantity::numeric, v.due_on::date, assigner.id, v.assigned_at::timestamptz, v.transferred, v.origin::bigint,
    v.done::numeric, v.done_on::date, approver.id, v.approved_at::timestamptz, v.rework::smallint,
    v.delay_excuse, CASE WHEN v.delay_excuse IS NOT NULL THEN excuser.id END,
    v.quality_excuse, CASE WHEN v.quality_excuse IS NOT NULL THEN excuser.id END,
    v.stage, assigner.id, v.assigned_at::timestamptz
FROM (VALUES
${rows}
) AS v (id, year, number, official, basis, task, title, output, coefficient, share, hours, kind, quantity, due_on, assigner, assigned_at,
    transferred, origin, done, done_on, approver, approved_at, rework, delay_excuse, quality_excuse, excuser, stage)
${join("official")}
JOIN officials AS assigner ON assigner.user_id = v.assigner
LEFT JOIN catalogs ON catalogs.year = v.year AND catalogs.status = 'approved' AND v.task IS NOT NULL
LEFT JOIN products ON products.catalog_id = catalogs.id AND products.task = v.task
LEFT JOIN officials AS approver ON approver.user_id = v.approver
LEFT JOIN officials AS excuser ON excuser.user_id = v.excuser;`;
}

function proposals(sample: Sample, user: (username?: string) => string | null): string {
  return `INSERT INTO work_requests (id, period_id, official_id, product_id, title, output, coefficient, quantity, due_on, reason, status,
    reviewer_id, assignment_id, created_at, opened_at, decided_at)
OVERRIDING SYSTEM VALUE
SELECT v.id, periods.id, officials.id, products.id, v.title, v.output, v.coefficient::numeric, v.quantity::numeric, v.due_on::date, v.reason,
    v.status, reviewer.id, v.assignment::bigint, v.created_at::timestamptz, v.created_at::timestamptz, v.decided_at::timestamptz
FROM (VALUES
${values(
  sample.proposals.map((item) => [
    item.id,
    item.period.year,
    item.period.number,
    user(item.official),
    item.task,
    item.title,
    item.output,
    item.coefficient,
    item.quantity,
    item.due,
    item.reason,
    item.status,
    user(item.reviewer),
    item.accepted?.id,
    item.createdAt,
    item.decidedAt,
  ]),
)}
) AS v (id, year, number, official, task, title, output, coefficient, quantity, due_on, reason, status, reviewer, assignment, created_at,
    decided_at)
${join("official")}
JOIN officials AS reviewer ON reviewer.user_id = v.reviewer
LEFT JOIN catalogs ON catalogs.year = v.year AND catalogs.status = 'approved' AND v.task IS NOT NULL
LEFT JOIN products ON products.catalog_id = catalogs.id AND products.task = v.task;`;
}

function actions(sample: Sample, user: (username?: string) => string | null, files: Map<string, string>): string {
  const ordered = [...sample.actions].sort((a, b) => toMoment(a.at) - toMoment(b.at));
  return `INSERT INTO work_actions (assignment_id, request_id, official_id, kind, actor_id, completed_quantity, files, outcome, reason,
    delay_excuse, quality_excuse, new_official_id, saved_at, committed_at)
SELECT v.assignment::bigint, v.request::bigint, holder.id, v.kind, actor.id, v.done::numeric, v.files::uuid[], v.outcome, v.reason, v.delay_excuse,
    v.quality_excuse, receiver.id, v.at::timestamptz, v.at::timestamptz
FROM (VALUES
${values(
  ordered.map((action, index) => [
    index,
    action.task?.id,
    action.proposal?.id,
    user(action.task?.official ?? action.proposal?.official),
    action.kind,
    user(action.actor),
    action.done,
    `{${action.upload && files.has(action.upload.key) ? files.get(action.upload.key) : ""}}`,
    action.outcome,
    action.reason,
    action.delayExcuse,
    action.qualityExcuse,
    user(action.receiver),
    action.at,
  ]),
)}
) AS v (n, assignment, request, official, kind, actor, done, files, outcome, reason, delay_excuse, quality_excuse, receiver, at)
JOIN officials AS holder ON holder.user_id = v.official
JOIN officials AS actor ON actor.user_id = v.actor
LEFT JOIN officials AS receiver ON receiver.user_id = v.receiver
ORDER BY v.n;`;
}

function diary(sample: Sample): string {
  return `INSERT INTO work_logs (assignment_id, logged_on, hours, content, created_at)
SELECT v.assignment::bigint, v.logged_on::date, v.hours::numeric, v.content, v.created_at::timestamptz
FROM (VALUES
${values(sample.logs.map((log) => [log.task.id, log.day, log.hours, log.content, log.at]))}
) AS v (assignment, logged_on, hours, content, created_at);`;
}

export function renderSql(sample: Sample, accounts: Map<string, string>, files: Map<string, string> = new Map()): string {
  const user = (username?: string): string | null => {
    if (!username) {
      return null;
    }
    const id = accounts.get(username);
    if (!id) {
      throw new Error(`Chưa có tài khoản Keycloak của ${username}`);
    }
    return id;
  };
  const nextYear = PRODUCTS.map((product) => ({ ...product, points: NEXT_YEAR_POINTS[product.key] ?? product.points })).concat(NEXT_YEAR_PRODUCTS);
  const forms = sample.forms;
  const statements = [
    "BEGIN;",
    "SET LOCAL ROLE kpi;",
    "SET LOCAL search_path = kpi;",
    "SET LOCAL kpi.flow = 'on';",
    `DO $$
BEGIN
    IF ${HAS_DATA} THEN
        RAISE EXCEPTION 'Cơ sở dữ liệu đã có dữ liệu của ứng dụng kpi';
    END IF;
END
$$;`,
    `INSERT INTO units (code, name, place) VALUES (${literal(UNITS[0]!.code)}, ${literal(UNITS[0]!.name)}, ${literal(PLACE)});`,
    `INSERT INTO units (parent_id, code, name)
SELECT parent.id, v.code, v.name
FROM (VALUES
${values(UNITS.slice(1).map((unit) => [unit.code, unit.name, unit.parent]))}
) AS v (code, name, parent)
JOIN units AS parent ON parent.code = v.parent;`,
    `INSERT INTO units (code, name) VALUES (${literal(MANAGING_BODY.code)}, ${literal(MANAGING_BODY.name)});`,
    `UPDATE units SET managed_by = managing.id FROM units AS managing
WHERE managing.code = ${literal(MANAGING_BODY.code)} AND units.code = ${literal(UNITS[0]!.code)};`,
    `INSERT INTO job_positions (code, name, peer_group) VALUES
${values(POSITIONS.map((position) => [position.code, position.name, position.peerGroup]))};`,
    `INSERT INTO officials (user_id, full_name, unit_id, job_position_id, title, role, started_on)
SELECT v.user_id, v.full_name, units.id, job_positions.id, v.title, v.role, v.started_on::date
FROM (VALUES
${values(sample.people.map((item) => [user(item.username), fullName(item), item.unit, item.position, item.title, item.rank, item.startedOn]))}
) AS v (user_id, full_name, unit, position, title, role, started_on)
JOIN units ON units.code = v.unit
JOIN job_positions ON job_positions.code = v.position;`,
    `INSERT INTO officials (user_id, full_name, unit_id, title, role, started_on)
SELECT ${literal(user(SUPERIOR.username))}, ${literal(fullName(SUPERIOR))}, units.id, ${literal(SUPERIOR.title)}, 'head', ${literal(SUPERIOR.startedOn)}::date
FROM units WHERE units.code = ${literal(MANAGING_BODY.code)};`,
    `INSERT INTO supervision (deputy_id, official_id)
SELECT deputy.id, member.id
FROM (VALUES
${values(SUPERVISION.flatMap(([deputy, members]) => members.map((member) => [user(deputy), user(member)])))}
) AS v (deputy, member)
JOIN officials AS deputy ON deputy.user_id = v.deputy
JOIN officials AS member ON member.user_id = v.member;`,
    ...sample.approvedYears.map((year) => catalog(year, PRODUCTS)),
    catalog(sample.draftYear, nextYear),
    catalogStates(sample, user),
    `INSERT INTO org_ratings (unit_id, year, level)
SELECT units.id, v.year, v.level
FROM (VALUES
${values(sample.ratings.map((rating) => [rating.unit, rating.year, rating.level]))}
) AS v (unit, year, level)
JOIN units ON units.code = v.unit;`,
    `INSERT INTO rating_conditions (official_id, year, kind, decided_on, note)
SELECT officials.id, v.year, 'discipline', v.decided_on::date, v.note
FROM (VALUES
${values(sample.conditions.map((condition) => [user(condition.official), condition.year, condition.decidedOn, condition.note]))}
) AS v (official, year, decided_on, note)
JOIN officials ON officials.user_id = v.official;`,
    `INSERT INTO absences (official_id, year, month, reason, note)
SELECT officials.id, v.year, v.month, v.reason, v.note
FROM (VALUES
${values(sample.absences.map((absence) => [user(absence.official), absence.year, absence.month, absence.reason, absence.note]))}
) AS v (official, year, month, reason, note)
JOIN officials ON officials.user_id = v.official;`,
    `INSERT INTO periods (year, number) VALUES ${[...sample.history, sample.current].map((period) => `(${period.year}, ${period.number})`).join(", ")};`,
    assignments(
      sample.tasks.filter((task) => !task.from),
      user,
    ),
  ];
  const transfers = sample.tasks.filter((task) => task.from);
  if (transfers.length > 0) {
    statements.push(assignments(transfers, user));
  }
  statements.push("SELECT setval(pg_get_serial_sequence('kpi.assignments', 'id'), (SELECT max(id) FROM assignments));");
  if (sample.proposals.length > 0) {
    statements.push(
      proposals(sample, user),
      "SELECT setval(pg_get_serial_sequence('kpi.work_requests', 'id'), (SELECT max(id) FROM work_requests));",
    );
  }
  if (sample.actions.length > 0) {
    statements.push(actions(sample, user, files));
  }
  if (sample.logs.length > 0) {
    statements.push(diary(sample));
  }
  statements.push(
    `INSERT INTO monthly_forms (period_id, official_id, strengths, weaknesses)
SELECT periods.id, officials.id, v.strengths, v.weaknesses
FROM (VALUES
${values(forms.map((form) => [form.period.year, form.period.number, user(form.official), form.strengths, form.weaknesses]))}
) AS v (year, number, official, strengths, weaknesses)
${join("official")};`,
    `INSERT INTO general_scores (period_id, official_id, criterion, self_score, confirmed_score, adjust_reason)
SELECT periods.id, officials.id, v.criterion, v.self_score, v.confirmed_score, v.adjust_reason
FROM (VALUES
${values(forms.flatMap((form) => form.scores.map((score) => [form.period.year, form.period.number, user(form.official), score.criterion, score.self, score.confirmed, score.reason])))}
) AS v (year, number, official, criterion, self_score, confirmed_score, adjust_reason)
${join("official")};`,
    `INSERT INTO leader_assessments (period_id, official_id, organizing, organizing_reason, unity, unity_reason, assessed_by)
SELECT periods.id, officials.id, CASE WHEN v.organizing_reason IS NULL THEN 'full' ELSE 'reduced' END, v.organizing_reason,
    CASE WHEN v.unity_reason IS NULL THEN 'full' ELSE 'reduced' END, v.unity_reason, assessor.id
FROM (VALUES
${values(sample.assessments.map((item) => [item.period.year, item.period.number, user(item.official), item.organizing, item.unity, user(item.assessor)]))}
) AS v (year, number, official, organizing_reason, unity_reason, assessor)
${join("official")}
JOIN officials AS assessor ON assessor.user_id = v.assessor;`,
    `UPDATE monthly_forms SET submitted_at = v.submitted_at::timestamptz
FROM (VALUES
${values(forms.filter((form) => form.submittedAt).map((form) => [form.period.year, form.period.number, user(form.official), form.submittedAt]))}
) AS v (year, number, official, submitted_at)
${join("official")}
WHERE monthly_forms.period_id = periods.id AND monthly_forms.official_id = officials.id;`,
  );
  const confirmed = forms.filter((form) => form.confirmedAt !== undefined);
  if (confirmed.length > 0) {
    statements.push(`DO $$
DECLARE
    changed integer;
BEGIN
    LOOP
        UPDATE monthly_forms SET reviewer_comment = v.comment, confirmed_by = confirmer.id, confirmed_at = v.confirmed_at::timestamptz
        FROM (VALUES
${values(confirmed.map((form) => [form.period.year, form.period.number, user(form.official), form.comment, user(form.confirmer), form.confirmedAt!]))}
        ) AS v (year, number, official, comment, confirmer, confirmed_at)
        ${join("official")}
        JOIN officials AS confirmer ON confirmer.user_id = v.confirmer
        WHERE monthly_forms.period_id = periods.id AND monthly_forms.official_id = officials.id
            AND monthly_forms.confirmed_at IS NULL AND form_blocker(monthly_forms.period_id, monthly_forms.official_id) IS NULL;
        GET DIAGNOSTICS changed = ROW_COUNT;
        EXIT WHEN changed = 0;
    END LOOP;
END
$$;`);
  }
  if (sample.closed.length > 0) {
    statements.push(`DO $$
DECLARE
    closing integer;
BEGIN
    FOR closing IN
        SELECT periods.id FROM periods
        WHERE (periods.year, periods.number) IN (${sample.closed.map((period) => `(${period.year}, ${period.number})`).join(", ")})
        ORDER BY periods.due_from
    LOOP
        PERFORM close_period(closing);
    END LOOP;
END
$$;`);
  }
  if (sample.appeals.length > 0) {
    statements.push(`INSERT INTO appeals (official_id, period_id, content, received_on, opened_at)
SELECT officials.id, periods.id, v.content, v.received_on::date, (v.received_on::date + time '08:00')::timestamptz
FROM (VALUES
${values(sample.appeals.map((appeal, index) => [index, appeal.period.year, appeal.period.number, user(appeal.official), appeal.content, appeal.receivedOn]))}
) AS v (n, year, number, official, content, received_on)
${join("official")}
ORDER BY v.n;`);
    for (const appeal of sample.appeals.filter((item) => item.response && !item.raise)) {
      statements.push(`UPDATE appeals SET status = 'rejected', response = ${literal(appeal.response)}, responded_by = responder.id,
    responded_at = ${literal(appeal.respondedAt)}::timestamptz
FROM officials AS responder, officials AS holder, periods
WHERE responder.user_id = ${literal(user(appeal.responder))} AND holder.user_id = ${literal(user(appeal.official))}
    AND periods.kind = 'month' AND periods.year = ${appeal.period.year} AND periods.number = ${appeal.period.number}
    AND appeals.official_id = holder.id AND appeals.period_id = periods.id;`);
    }
  }
  if (sample.annual) {
    statements.push(annual(sample.annual, user, files));
  }
  statements.push("RESET ROLE;", "UPDATE core.notifications SET app = 'kpi' WHERE app IS NULL AND link LIKE '/apps/kpi/%';", "COMMIT;");
  return `${statements.join("\n\n")}\n`;
}

function annual(plan: AnnualPlan, user: (username?: string) => string | null, files: Map<string, string>): string {
  const handling = Object.entries(TEXTS.handling)
    .map(([level, text]) => `WHEN ${literal(level)} THEN ${literal(text)}`)
    .join(" ");
  return `DO $$
DECLARE
    personnel integer := (SELECT officials.id FROM kpi.officials WHERE officials.user_id = ${literal(user(PERSONNEL))});
    person record;
    standing kpi.annual_standing;
    chosen text;
    excellent integer;
BEGIN
    FOR person IN
        SELECT officials.id, v.at FROM (VALUES
${values(plan.forms.map((form) => [user(form.official), form.at]))}
        ) AS v (official, at)
        JOIN kpi.officials ON officials.user_id = v.official
        ORDER BY v.at
    LOOP
        standing := kpi.rating_of(person.id, ${plan.year});
        CONTINUE WHEN standing.official_id IS NULL OR NOT standing.eligible;
        INSERT INTO kpi.annual_forms (official_id, year, self_level, submitted_at)
        VALUES (person.id, ${plan.year}, CASE WHEN standing.forced_fail THEN 'good' ELSE standing.raw_level END, person.at::timestamptz);
    END LOOP;
    FOR person IN
        SELECT officials.id, v.minutes::uuid AS minutes, v.proposal, v.at FROM (VALUES
${values(plan.dossiers.map((dossier) => [user(dossier.official), files.get(`minutes:${dossier.unit}`), dossier.proposal, dossier.at]))}
        ) AS v (official, minutes, proposal, at)
        JOIN kpi.officials ON officials.user_id = v.official
    LOOP
        standing := kpi.rating_of(person.id, ${plan.year});
        CONTINUE WHEN standing.official_id IS NULL OR NOT standing.eligible;
        INSERT INTO kpi.annual_dossiers (official_id, year, minutes_file, proposed_level, proposed_by, proposed_at, updated_at)
        VALUES (
            person.id, ${plan.year}, person.minutes,
            CASE WHEN person.proposal = 'good' AND standing.raw_level = 'excellent' THEN 'good' ELSE standing.raw_level END,
            personnel, person.at::timestamptz, person.at::timestamptz
        );
    END LOOP;
    FOR person IN
        SELECT officials.id, annual_dossiers.proposed_level FROM (VALUES
${values(plan.decisions.map((official) => [user(official)]))}
        ) AS v (official)
        JOIN kpi.officials ON officials.user_id = v.official
        JOIN kpi.annual_dossiers ON annual_dossiers.official_id = officials.id AND annual_dossiers.year = ${plan.year}
        ORDER BY (kpi.rating_of(officials.id, ${plan.year})).average DESC, officials.id
    LOOP
        standing := kpi.rating_of(person.id, ${plan.year});
        chosen := person.proposed_level;
        SELECT count(*) INTO excellent
        FROM kpi.annual_ratings JOIN kpi.annual_levels(${plan.year}) AS levels ON levels.official_id = annual_ratings.official_id
        WHERE annual_ratings.year = ${plan.year} AND annual_ratings.level = 'excellent'
            AND levels.agency_id = standing.agency_id AND levels.peer_group = standing.peer_group;
        IF chosen = 'excellent' AND excellent >= standing.allowed THEN
            chosen := 'good';
        END IF;
        INSERT INTO kpi.annual_ratings (official_id, year, level, handling, decision_number, decision_date, decided_by)
        VALUES (
            person.id, ${plan.year}, chosen, CASE chosen ${handling} END, ${literal(ANNUAL.decision)}, ${literal(plan.decisionDate)}::date,
            kpi.rater_of(person.id)
        );
    END LOOP;
END
$$;`;
}

export function renderRevisions(sample: Sample, accounts: Map<string, string>): string {
  const accepted = sample.appeals.filter((item) => item.raise);
  if (accepted.length === 0) {
    return "";
  }
  const blocks = accepted.map(
    (appeal) => `DO $$
DECLARE
    item kpi.appeals;
    resolver integer := (SELECT officials.id FROM kpi.officials WHERE officials.user_id = ${literal(accounts.get(appeal.responder!))});
BEGIN
    SELECT appeals.* INTO item FROM kpi.appeals
    JOIN kpi.officials ON officials.id = appeals.official_id
    JOIN kpi.periods ON periods.id = appeals.period_id
    WHERE officials.user_id = ${literal(accounts.get(appeal.official))} AND periods.kind = 'month'
        AND periods.year = ${appeal.period.year} AND periods.number = ${appeal.period.number};
    UPDATE kpi.appeals SET status = 'accepted', response = ${literal(appeal.response)}, responded_by = resolver,
        responded_at = ${literal(appeal.respondedAt)}::timestamptz
    WHERE appeals.id = item.id;
    EXECUTE format('SET LOCAL kpi.revising = %L', item.id);
    INSERT INTO kpi.result_revisions (period_id, official_id, version, appeal_id, general_points, result_points, total, score_level, reason,
        decided_by, decided_at)
    SELECT results.period_id, results.official_id, 2, item.id, results.general_points, least(results.result_points + ${appeal.raise}, 70), 0,
        'fail', ${literal(appeal.response)}, resolver, ${literal(appeal.respondedAt)}::timestamptz
    FROM kpi.current_results AS results
    WHERE results.period_id = item.period_id AND results.official_id = item.official_id;
    SET LOCAL kpi.revising = '';
END
$$;`,
  );
  return ["BEGIN;", "SET LOCAL ROLE kpi;", "SET LOCAL search_path = kpi;", "SET LOCAL kpi.flow = 'on';", ...blocks, "COMMIT;"].join("\n\n") + "\n";
}
