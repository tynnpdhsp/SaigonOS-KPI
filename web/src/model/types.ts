// SPDX-License-Identifier: Apache-2.0
export interface Unit {
  id: number;
  parent_id: number | null;
  managed_by: number | null;
  code: string;
  name: string;
}

export interface Official {
  id: number;
  user_id: string | null;
  full_name: string;
  unit_id: number;
  title: string;
  role: "head" | "deputy" | "staff";
}

export interface Period {
  id: number;
  kind: "month" | "quarter";
  year: number;
  number: number;
  due_from: string;
  due_to: string;
  status: "open" | "closed";
}

export type Stage = "draft" | "open" | "submitted" | "unable" | "approved" | "transferred";

export interface Assignment {
  id: number;
  period_id: number;
  official_id: number;
  basis: "catalog" | "outside" | "hours";
  product_id: number | null;
  title: string;
  output: string;
  outside_reason: string | null;
  kind: "planned" | "extra" | "adhoc";
  coefficient: number;
  share: number;
  hours: number | null;
  quantity: number;
  due_on: string;
  needs_file: boolean;
  stage: Stage;
  assigned_by: number | null;
  assigned_at: string;
  reviewer_id: number | null;
  opened_at: string | null;
  transferred: boolean;
  transferred_from: number | null;
  completed_quantity: number | null;
  completed_on: string | null;
  approved_at: string | null;
  rework_count: number;
  delay_excuse: string | null;
  quality_excuse: string | null;
}

export const ASSIGNMENT_FIELDS =
  "id,period_id,official_id,basis,product_id,title,output,outside_reason,kind,coefficient,share,hours,quantity,due_on,needs_file," +
  "stage,assigned_by,assigned_at,reviewer_id,opened_at,transferred,transferred_from,completed_quantity,completed_on,approved_at," +
  "rework_count,delay_excuse,quality_excuse";

export interface WorkAction {
  id: number;
  assignment_id: number | null;
  request_id: number | null;
  official_id: number;
  kind: "report" | "unable" | "review" | "handle" | "decide";
  actor_id: number;
  completed_quantity: number | null;
  note: string | null;
  files: string[];
  outcome: "approve" | "rework" | "transfer" | "keep" | "accept" | "reject" | null;
  reason: string | null;
  delay_excuse: string | null;
  quality_excuse: string | null;
  new_official_id: number | null;
  saved_at: string;
  committed_at: string | null;
}

export interface WorkLog {
  id: number;
  assignment_id: number;
  official_id: number;
  logged_on: string;
  hours: number;
  content: string;
  created_at: string;
}

export interface WorkRequest {
  id: number;
  period_id: number;
  official_id: number;
  product_id: number | null;
  title: string;
  output: string;
  coefficient: number | null;
  quantity: number;
  due_on: string;
  reason: string;
  status: "pending" | "accepted" | "rejected";
  reviewer_id: number | null;
  assignment_id: number | null;
  created_at: string;
  opened_at: string | null;
  decided_at: string | null;
}

export interface Product {
  id: number;
  catalog_id: number;
  level: number;
  task: string;
  output: string;
  coefficient: number;
  needs_file: boolean;
}

export interface TaskScore {
  id: number;
  title: string;
  output: string;
  kind: Assignment["kind"];
  transferred: boolean;
  effective_coefficient: number;
  quantity: number;
  due_on: string;
  completed_quantity: number | null;
  completed_on: string | null;
  rework_count: number;
  assigned: number;
  completed: number;
  late_days: number;
  on_time: number;
  quality: number;
}

export type LevelCode = "excellent" | "good" | "pass" | "fail";

export interface Score {
  period_id?: number;
  official_id: number;
  unit_id: number;
  role: Official["role"];
  absent: boolean;
  assigned: number;
  completed: number;
  a: number | null;
  b: number | null;
  c: number | null;
  d?: number | null;
  dd?: number | null;
  e?: number | null;
  result_points: number | null;
  general_points: number | null;
  total: number | null;
  score_level?: LevelCode | null;
  version?: number;
}

export interface AppealCase {
  id: number;
  official_id: number;
  period_id: number | null;
  period_kind: Period["kind"] | null;
  period_number: number | null;
  year: number;
  content: string;
  received_on: string;
  due_on: string;
  opened_at: string | null;
  status: "open" | "accepted" | "rejected";
  response: string | null;
  responded_by: number | null;
  responded_at: string | null;
  resolver_id: number | null;
}

export interface ResultRevision {
  id: number;
  period_id: number;
  official_id: number;
  version: number;
  appeal_id: number;
  general_points: number;
  result_points: number;
  total: number;
  score_level: LevelCode;
  reason: string;
  decided_by: number | null;
  decided_at: string;
}

export interface AnnualRating {
  official_id: number;
  year: number;
  version: number;
  average: number | null;
  months: number | null;
  self_level: LevelCode | null;
  level: LevelCode;
  handling: string | null;
  note: string | null;
  decision_number: string;
  decision_date: string;
  decided_by: number | null;
  decided_at: string;
  appeal_id: number | null;
}

export interface AnnualProposal {
  official_id: number;
  periods: number;
  months: number;
  average: number | null;
  eligible: boolean;
  forced_fail: boolean;
  proposed_level: LevelCode | null;
  capped: boolean;
  tied: boolean;
  limited_by_org: boolean;
}

export interface AnnualForm {
  official_id: number;
  year: number;
  self_level: LevelCode;
  submitted_at: string;
}

export interface AnnualDossier {
  official_id: number;
  year: number;
  minutes_file: string | null;
  party_file: string | null;
  proposed_level: LevelCode | null;
  proposal_note: string | null;
  proposed_by: number | null;
  proposed_at: string | null;
  updated_at: string;
}

export interface PublishedRating {
  official_id: number;
  full_name: string;
  title: string;
  unit_name: string;
  level: LevelCode;
  decision_number: string;
  decision_date: string;
}

export interface ResultDocument {
  id: number;
  kind: "monthly" | "annual";
  official_id: number;
  period_id: number | null;
  year: number | null;
  version: number;
  file_id: string;
  created_by: number | null;
  created_at: string;
}

export interface Catalog {
  id: number;
  year: number;
  name: string;
  status: "draft" | "submitted" | "approved";
  standard_hours: number | null;
  submitted_by: number | null;
  submitted_at: string | null;
  approved_at: string | null;
}

export interface ComplexityGroup {
  catalog_id: number;
  level: number;
  max_points: number;
  description: string | null;
}

export interface CatalogProduct {
  id: number;
  catalog_id: number;
  level: number;
  task: string;
  detail: string | null;
  output: string;
  points: number;
  is_standard: boolean;
  max_points: number;
  coefficient: number | null;
  needs_file: boolean;
}

export interface CatalogReview {
  id: number;
  catalog_id: number;
  action: "submit" | "return" | "approve";
  reason: string | null;
  acted_by: number | null;
  acted_at: string;
}

export interface Config {
  id: number;
  note: string;
  min_reason_length: number;
  result_max: number;
  general_max: number;
  excellent_from: number;
  good_from: number;
  pass_from: number;
  leader_reduced: number;
  min_months: number;
  appeal_days: number;
}

export interface JobPosition {
  id: number;
  code: string;
  name: string;
}

export interface Section {
  code: string;
  title: string;
}

export interface Criterion {
  code: string;
  section: string;
  title: string;
  max_points: number;
}

export interface MonthlyForm {
  period_id: number;
  official_id: number;
  strengths: string | null;
  weaknesses: string | null;
  submitted_at: string | null;
  reviewer_comment: string | null;
  confirmed_by: number | null;
  confirmed_at: string | null;
}

export interface GeneralScore {
  period_id: number;
  official_id: number;
  criterion: string;
  self_score: number;
  confirmed_score: number | null;
  adjust_reason: string | null;
}

export interface LeaderAssessment {
  period_id: number;
  official_id: number;
  organizing: "full" | "reduced";
  organizing_reason: string | null;
  unity: "full" | "reduced";
  unity_reason: string | null;
  assessed_by: number | null;
  assessed_at: string;
}

export interface Blocker {
  kind: "running" | "task" | "request" | "no_tasks" | "form";
  official_id: number | null;
  item: number | null;
  message: string;
}

export interface DashboardPerson extends Score {
  job_position_id: number;
  tasks: number;
  late_tasks: number;
}

export interface DashboardSummary {
  closed: boolean;
  officials: number;
  scored: number;
  average: number | null;
  tasks: number;
  late_tasks: number;
  late_rate: number | null;
  below_pass: number;
  excellent: number;
  good: number;
  pass: number;
  fail: number;
}

export interface TrendRow {
  period_id: number;
  number: number;
  closed: boolean;
  department_id: number;
  average: number | null;
  scored: number;
}

export interface Indicator {
  official_id: number;
  unit_id: number;
  open_tasks: number;
  due_soon: number;
  overdue: number;
  waiting: number;
  projected: number | null;
  at_risk: boolean;
}

export interface SummaryRow {
  official_id: number;
  part: "month" | "quarter" | "half" | "year";
  number: number;
  average: number;
  months: number;
  expected: number;
}

export interface Directory {
  me: Official;
  unit: Unit | undefined;
  officials: Map<number, Official>;
  units: Map<number, Unit>;
  periods: Period[];
  current: Period | undefined;
  config: Config;
  managing: Set<number>;
  superior: boolean;
  heads: boolean;
  evaluates: Official[];
  personnel: boolean;
  leader: boolean;
}
