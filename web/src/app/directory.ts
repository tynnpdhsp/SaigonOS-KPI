// SPDX-License-Identifier: Apache-2.0
import { createContext, useContext } from "react";
import type { Config, Directory, Official, Period, Unit } from "../model/types";
import { get } from "../services/api";
import { roles } from "../services/auth";
import { evaluableBy } from "./people";
import { today } from "../utils/format";

export class UnlinkedError extends Error {}

export async function loadDirectory(): Promise<Directory> {
  const [id, officials, units, periods, config] = await Promise.all([
    get<number | null>("rpc/me"),
    get<Official[]>("officials?select=id,user_id,full_name,unit_id,title,role&ended_on=is.null&order=full_name"),
    get<Unit[]>("units?select=id,parent_id,managed_by,code,name&order=id"),
    get<Period[]>("periods?select=id,kind,year,number,due_from,due_to,status&order=year,number"),
    get<Config>("rpc/current_config"),
  ]);
  const byId = new Map(officials.map((official) => [official.id, official]));
  const me = id === null ? undefined : byId.get(id);
  if (!me) {
    throw new UnlinkedError("Tài khoản chưa được gắn với hồ sơ công chức");
  }
  const day = today();
  const unitMap = new Map(units.map((unit) => [unit.id, unit]));
  const managing = new Set(units.flatMap((unit) => (unit.managed_by === null ? [] : [unit.managed_by])));
  const granted = roles();
  return {
    me,
    unit: unitMap.get(me.unit_id),
    officials: byId,
    units: unitMap,
    periods,
    current: periods.find((period) => period.due_from <= day && day <= period.due_to),
    config,
    managing,
    superior: managing.has(me.unit_id),
    heads: me.role === "head" && granted.includes("kpi.truong-phong"),
    evaluates: evaluableBy(me, byId, unitMap, granted),
    personnel: granted.includes("kpi.to-chuc-can-bo"),
    leader: granted.includes("kpi.lanh-dao"),
  };
}

export const DirectoryContext = createContext<Directory | undefined>(undefined);

export function useDirectory(): Directory {
  const directory = useContext(DirectoryContext);
  if (!directory) {
    throw new Error("Chưa tải danh bạ của ứng dụng");
  }
  return directory;
}
