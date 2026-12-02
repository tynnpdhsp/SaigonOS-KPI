// SPDX-License-Identifier: Apache-2.0
import type { Caller, TestDatabase } from "./database.ts";

export interface Person {
  id: number;
  caller: Caller;
}

export interface Organization {
  agency: number;
  unitA: number;
  unitB: number;
  managing: number;
  director: Person;
  deputyDirector: Person;
  headA: Person;
  deputyA: Person;
  staffA1: Person;
  staffA2: Person;
  headB: Person;
  staffB1: Person;
  hr: Person;
  superior: Person;
}

interface Spec {
  key: Exclude<keyof Organization, "agency" | "unitA" | "unitB" | "managing">;
  name: string;
  unit: "agency" | "unitA" | "unitB" | "managing";
  position: "leader" | "manager" | "specialist" | null;
  title: string;
  role: "head" | "deputy" | "staff";
  roles: string[];
}

const PEOPLE: Spec[] = [
  { key: "director", name: "Giám đốc", unit: "agency", position: "leader", title: "Giám đốc", role: "head", roles: ["kpi.lanh-dao"] },
  { key: "deputyDirector", name: "Phó Giám đốc", unit: "agency", position: "leader", title: "Phó Giám đốc", role: "deputy", roles: ["kpi.lanh-dao"] },
  { key: "headA", name: "Trưởng phòng A", unit: "unitA", position: "manager", title: "Trưởng phòng", role: "head", roles: ["kpi.truong-phong"] },
  { key: "deputyA", name: "Phó phòng A", unit: "unitA", position: "manager", title: "Phó Trưởng phòng", role: "deputy", roles: ["kpi.cong-chuc"] },
  { key: "staffA1", name: "Chuyên viên A1", unit: "unitA", position: "specialist", title: "Chuyên viên", role: "staff", roles: ["kpi.cong-chuc"] },
  { key: "staffA2", name: "Chuyên viên A2", unit: "unitA", position: "specialist", title: "Chuyên viên", role: "staff", roles: ["kpi.cong-chuc"] },
  { key: "headB", name: "Trưởng phòng B", unit: "unitB", position: "manager", title: "Trưởng phòng", role: "head", roles: ["kpi.truong-phong"] },
  { key: "staffB1", name: "Chuyên viên B1", unit: "unitB", position: "specialist", title: "Chuyên viên", role: "staff", roles: ["kpi.cong-chuc"] },
  { key: "hr", name: "Chuyên viên tổ chức", unit: "agency", position: "specialist", title: "Chuyên viên", role: "staff", roles: ["kpi.to-chuc-can-bo"] },
  { key: "superior", name: "Chủ tịch", unit: "managing", position: null, title: "Chủ tịch", role: "head", roles: ["kpi.cap-tren"] },
];

export async function organization(db: TestDatabase): Promise<Organization> {
  const [agency] = await db.owner("INSERT INTO units (code, name) VALUES ('SO', 'Sở thử nghiệm') RETURNING id");
  const units = {
    agency: Number(agency!.id),
    unitA: 0,
    unitB: 0,
    managing: 0,
  };
  for (const [key, code] of [["unitA", "PA"], ["unitB", "PB"]] as const) {
    const [row] = await db.owner("INSERT INTO units (parent_id, code, name) VALUES ($1, $2, $3) RETURNING id", [
      units.agency,
      code,
      `Phòng ${code}`,
    ]);
    units[key] = Number(row!.id);
  }
  const [managing] = await db.owner("INSERT INTO units (code, name) VALUES ('UB', 'Ủy ban thử nghiệm') RETURNING id");
  units.managing = Number(managing!.id);
  await db.owner("UPDATE units SET managed_by = $1 WHERE id = $2", [units.managing, units.agency]);
  const positions: Record<string, number> = {};
  for (const [key, group] of [["leader", "lanh-dao"], ["manager", "quan-ly"], ["specialist", "chuyen-mon"]] as const) {
    const [row] = await db.owner(
      "INSERT INTO job_positions (code, name, peer_group) VALUES ($1, $2, $3) RETURNING id",
      [key.toUpperCase(), key, group],
    );
    positions[key] = Number(row!.id);
  }
  const people: Partial<Organization> = { ...units };
  for (const spec of PEOPLE) {
    const sub = `u-${spec.key}`;
    const [row] = await db.owner(
      `INSERT INTO officials (user_id, full_name, unit_id, job_position_id, title, role, started_on)
       VALUES ($1, $2, $3, $4, $5, $6, '2026-01-01') RETURNING id`,
      [sub, spec.name, units[spec.unit], spec.position && positions[spec.position], spec.title, spec.role],
    );
    people[spec.key] = { id: Number(row!.id), caller: { sub, roles: spec.roles } };
  }
  return people as Organization;
}
