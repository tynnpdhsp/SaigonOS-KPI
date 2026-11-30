// SPDX-License-Identifier: Apache-2.0
import type { Official, Unit } from "../model/types";

export function evaluableBy(me: Official, officials: Map<number, Official>, units: Map<number, Unit>): Official[] {
  return [...officials.values()]
    .filter((person) => {
      if (person.id === me.id || me.role !== "head") {
        return false;
      }
      return person.role === "head"
        ? units.get(person.unit_id)?.parent_id === me.unit_id
        : person.unit_id === me.unit_id;
    })
    .sort((a, b) => a.full_name.localeCompare(b.full_name, "vi"));
}

export function nameOf(officials: Map<number, Official>, id: number | null | undefined): string {
  return (id !== null && id !== undefined && officials.get(id)?.full_name) || "–";
}
