// SPDX-License-Identifier: Apache-2.0
import { COLORS } from "../styles/theme";
import { today } from "../utils/format";
import type { Assignment, Config, Period } from "./types";

export type Status = "approved" | "waiting" | "rework" | "overdue" | "open" | "transferred";

export const STATUS: Record<Status, { label: string; color: string; dot: string }> = {
  open: { label: "Đang làm", color: "blue", dot: COLORS.blue },
  waiting: { label: "Chờ duyệt", color: "gold", dot: COLORS.amber },
  rework: { label: "Làm lại", color: "orange", dot: "#ea580c" },
  overdue: { label: "Quá hạn", color: "red", dot: COLORS.red },
  approved: { label: "Đã duyệt", color: "green", dot: "#16a34a" },
  transferred: { label: "Đã chuyển", color: "default", dot: "#94a3b8" },
};

export const STATUS_ORDER: Status[] = ["open", "waiting", "rework", "overdue", "approved", "transferred"];

export const KIND: Record<Assignment["kind"], string> = {
  planned: "Được giao",
  extra: "Nhận thêm",
  adhoc: "Đột xuất",
};

export function statusOf(task: Assignment, day = today()): Status {
  if (task.transferred) {
    return "transferred";
  }
  if (task.approved_at) {
    return "approved";
  }
  if (task.completed_on) {
    return "waiting";
  }
  if (task.rework_count > 0) {
    return "rework";
  }
  return task.due_on < day ? "overdue" : "open";
}

export function countByStatus(tasks: Assignment[], day = today()): Record<Status, number> {
  const counts = Object.fromEntries(STATUS_ORDER.map((status) => [status, 0])) as Record<Status, number>;
  for (const task of tasks) {
    counts[statusOf(task, day)] += 1;
  }
  return counts;
}

export function periodName(period: Period): string {
  return period.kind === "month" ? `Tháng ${period.number}/${period.year}` : `Quý ${period.number}/${period.year}`;
}

export interface Level {
  label: string;
  color: string;
}

export function levelOf(total: number | null, config: Config): Level | undefined {
  if (total === null) {
    return undefined;
  }
  if (total >= config.excellent_from) {
    return { label: "Hoàn thành xuất sắc", color: "green" };
  }
  if (total >= config.good_from) {
    return { label: "Hoàn thành tốt", color: "cyan" };
  }
  if (total >= config.pass_from) {
    return { label: "Hoàn thành", color: "gold" };
  }
  return { label: "Không hoàn thành", color: "red" };
}
