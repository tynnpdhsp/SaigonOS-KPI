// SPDX-License-Identifier: Apache-2.0
import type { Directory, Official, Unit } from "../model/types";

export function teamLabel(directory: Directory): string {
  const parent = directory.unit?.parent_id;
  return directory.heads && parent !== null && parent !== undefined ? "Công việc của phòng" : "Công việc đã giao";
}

const EVALUATOR_ROLES = ["kpi.truong-phong", "kpi.lanh-dao", "kpi.cap-tren"];

export function evaluableBy(me: Official, officials: Map<number, Official>, units: Map<number, Unit>, roles: string[]): Official[] {
  if (me.role !== "head" || !roles.some((role) => EVALUATOR_ROLES.includes(role))) {
    return [];
  }
  return [...officials.values()]
    .filter((person) => person.id !== me.id && evaluatorOf(person, officials, units)?.id === me.id)
    .sort((a, b) => a.full_name.localeCompare(b.full_name, "vi"));
}

export function evaluatorOf(person: Official, officials: Map<number, Official>, units: Map<number, Unit>): Official | undefined {
  const own = units.get(person.unit_id);
  const unit = person.role === "head" ? (own?.parent_id ?? own?.managed_by) : person.unit_id;
  return [...officials.values()].find((item) => item.role === "head" && item.unit_id === unit && item.id !== person.id);
}

export function raterOf(person: Official, officials: Map<number, Official>, units: Map<number, Unit>): Official | undefined {
  let root = units.get(person.unit_id);
  while (root?.parent_id !== null && root?.parent_id !== undefined) {
    root = units.get(root.parent_id);
  }
  const head = [...officials.values()].find((item) => item.role === "head" && item.unit_id === root?.id);
  return head && head.id !== person.id ? head : evaluatorOf(person, officials, units);
}

export function nameOf(officials: Map<number, Official>, id: number | null | undefined): string {
  return (id !== null && id !== undefined && officials.get(id)?.full_name) || "–";
}
