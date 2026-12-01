// SPDX-License-Identifier: Apache-2.0
import type { Directory, Official, Unit } from "../model/types";

export function teamLabel(directory: Directory): string {
  const parent = directory.unit?.parent_id;
  return directory.heads && parent !== null && parent !== undefined ? "Công việc của phòng" : "Công việc đã giao";
}

export function evaluableBy(me: Official, officials: Map<number, Official>, units: Map<number, Unit>, roles: string[]): Official[] {
  const evaluator = me.role === "head" && (roles.includes("kpi.truong-phong") || roles.includes("kpi.lanh-dao"));
  const personnel = roles.includes("kpi.to-chuc-can-bo");
  return [...officials.values()]
    .filter((person) => {
      if (person.id === me.id) {
        return false;
      }
      const parent = units.get(person.unit_id)?.parent_id;
      if (evaluator && (person.role === "head" ? parent === me.unit_id : person.unit_id === me.unit_id)) {
        return true;
      }
      return personnel && person.role === "head" && parent === null;
    })
    .sort((a, b) => a.full_name.localeCompare(b.full_name, "vi"));
}

export function evaluatorOf(person: Official, officials: Map<number, Official>, units: Map<number, Unit>): Official | undefined {
  const unit = person.role === "head" ? units.get(person.unit_id)?.parent_id : person.unit_id;
  return [...officials.values()].find((item) => item.role === "head" && item.unit_id === unit && item.id !== person.id);
}

export function nameOf(officials: Map<number, Official>, id: number | null | undefined): string {
  return (id !== null && id !== undefined && officials.get(id)?.full_name) || "–";
}
