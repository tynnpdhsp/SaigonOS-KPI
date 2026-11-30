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

export interface Assignment {
  id: number;
  period_id: number;
  official_id: number;
  title: string;
  output: string;
  kind: "planned" | "extra" | "adhoc";
  coefficient: number;
  share: number;
  quantity: number;
  due_on: string;
  transferred: boolean;
  completed_quantity: number | null;
  completed_on: string | null;
  approved_at: string | null;
  rework_count: number;
}

export const ASSIGNMENT_FIELDS =
  "id,period_id,official_id,title,output,kind,coefficient,share,quantity,due_on,transferred,completed_quantity,completed_on,approved_at,rework_count";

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
