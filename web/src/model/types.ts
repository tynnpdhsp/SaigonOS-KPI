// SPDX-License-Identifier: Apache-2.0
export interface Unit {
  id: number;
  parent_id: number | null;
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
  result_points: number | null;
  general_points: number | null;
  total: number | null;
}

export interface Config {
  min_reason_length: number;
  result_max: number;
  general_max: number;
  excellent_from: number;
  good_from: number;
  pass_from: number;
}

export interface Directory {
  me: Official;
  unit: Unit | undefined;
  officials: Map<number, Official>;
  units: Map<number, Unit>;
  periods: Period[];
  current: Period | undefined;
  config: Config;
  heads: boolean;
}
