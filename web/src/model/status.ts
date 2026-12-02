// SPDX-License-Identifier: Apache-2.0
import { COLORS } from "../styles/theme";
import { today } from "../utils/format";
import type { AppealCase, Assignment, Config, LevelCode, MonthlyForm, Period, WorkRequest } from "./types";

export type Status = "draft" | "open" | "rework" | "overdue" | "waiting" | "unable" | "approved" | "transferred";

export const STATUS: Record<Status, { label: string; color: string; dot: string }> = {
  draft: { label: "Chưa gửi", color: "default", dot: "#94a3b8" },
  open: { label: "Đang làm", color: "blue", dot: COLORS.blue },
  rework: { label: "Làm lại", color: "orange", dot: "#ea580c" },
  overdue: { label: "Quá hạn", color: "red", dot: COLORS.red },
  waiting: { label: "Chờ duyệt", color: "gold", dot: COLORS.amber },
  unable: { label: "Chờ xử lý", color: "volcano", dot: "#c2410c" },
  approved: { label: "Đã duyệt", color: "green", dot: "#16a34a" },
  transferred: { label: "Đã chuyển", color: "default", dot: "#94a3b8" },
};

export const STATUS_ORDER: Status[] = ["draft", "open", "rework", "overdue", "waiting", "unable", "approved", "transferred"];

export const KIND: Record<Assignment["kind"], string> = {
  planned: "Được giao",
  extra: "Nhận thêm",
  adhoc: "Đột xuất",
};

export const BASIS: Record<Assignment["basis"], string> = {
  catalog: "Theo danh mục",
  outside: "Ngoài danh mục",
  hours: "Quy đổi theo giờ",
};

export function statusOf(task: Assignment, day = today()): Status {
  switch (task.stage) {
    case "transferred":
      return "transferred";
    case "approved":
      return "approved";
    case "submitted":
      return "waiting";
    case "unable":
      return "unable";
    case "draft":
      return "draft";
    default:
      if (task.rework_count > 0) {
        return "rework";
      }
      return task.due_on < day ? "overdue" : "open";
  }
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

export function periodLong(period: Period): string {
  return `${period.kind === "month" ? "Tháng" : "Quý"} ${period.number} năm ${period.year}`;
}

export interface Level {
  label: string;
  color: string;
}

export const LEVEL_ORDER: LevelCode[] = ["excellent", "good", "pass", "fail"];

export const LEVELS: Record<LevelCode, Level> = {
  excellent: { label: "Hoàn thành xuất sắc", color: "green" },
  good: { label: "Hoàn thành tốt", color: "cyan" },
  pass: { label: "Hoàn thành", color: "gold" },
  fail: { label: "Không hoàn thành", color: "red" },
};

export function levelCodeOf(total: number | null, config: Config): LevelCode | undefined {
  if (total === null) {
    return undefined;
  }
  if (total >= config.excellent_from) {
    return "excellent";
  }
  if (total >= config.good_from) {
    return "good";
  }
  return total >= config.pass_from ? "pass" : "fail";
}

export function levelOf(total: number | null, config: Config): Level | undefined {
  const code = levelCodeOf(total, config);
  return code && LEVELS[code];
}

export function yearLevel(row: SummaryRowLike | undefined, kind: Period["kind"], config: Config): Level | undefined {
  if (!row) {
    return undefined;
  }
  const enough = kind === "month" ? row.months >= config.min_months : row.months * 3 >= config.min_months;
  return enough ? levelOf(row.average, config) : undefined;
}

interface SummaryRowLike {
  average: number;
  months: number;
}

export function shownLevel(row: { total: number | null; score_level?: LevelCode | null }, config: Config): Level | undefined {
  return row.score_level ? LEVELS[row.score_level] : levelOf(row.total, config);
}

export type FormState = "none" | "draft" | "sent" | "confirmed";

export const FORM_STATE: Record<FormState, { label: string; color: string }> = {
  none: { label: "Chưa lập", color: "default" },
  draft: { label: "Chưa gửi", color: "default" },
  sent: { label: "Chờ xác nhận", color: "gold" },
  confirmed: { label: "Đã xác nhận", color: "green" },
};

export function formStateOf(form: MonthlyForm | undefined): FormState {
  if (!form) {
    return "none";
  }
  if (form.confirmed_at) {
    return "confirmed";
  }
  return form.submitted_at ? "sent" : "draft";
}

export function ended(period: Period, day = today()): boolean {
  return period.due_to < day;
}

export function pendingPeriod(periods: Period[], current: Period | undefined, day = today()): Period | undefined {
  return periods.find((period) => period.status === "open" && ended(period, day)) ?? current;
}

export type RequestStatus = "unsent" | "pending" | "accepted" | "rejected";

export const REQUEST_STATUS: Record<RequestStatus, { label: string; color: string }> = {
  unsent: { label: "Chưa gửi", color: "default" },
  pending: { label: "Chờ duyệt", color: "gold" },
  accepted: { label: "Đã chấp nhận", color: "green" },
  rejected: { label: "Không chấp nhận", color: "red" },
};

export function requestStatusOf(request: WorkRequest): RequestStatus {
  if (request.status !== "pending") {
    return request.status;
  }
  return request.opened_at ? "pending" : "unsent";
}

export type AppealState = "unsent" | "waiting" | "overdue" | "accepted" | "rejected";

export const APPEAL_STATE: Record<AppealState, { label: string; color: string }> = {
  unsent: { label: "Chưa gửi", color: "default" },
  waiting: { label: "Chờ giải quyết", color: "gold" },
  overdue: { label: "Quá hạn", color: "red" },
  accepted: { label: "Được chấp nhận", color: "green" },
  rejected: { label: "Không chấp nhận", color: "default" },
};

export const APPEAL_ORDER: AppealState[] = ["overdue", "waiting", "unsent", "accepted", "rejected"];

export function appealStateOf(appeal: AppealCase, day = today()): AppealState {
  if (appeal.status !== "open") {
    return appeal.status;
  }
  if (!appeal.opened_at) {
    return "unsent";
  }
  return appeal.due_on < day ? "overdue" : "waiting";
}

export function appealSubject(appeal: Pick<AppealCase, "period_kind" | "period_number" | "year">): string {
  if (appeal.period_kind) {
    return `Kết quả ${appeal.period_kind === "month" ? "tháng" : "quý"} ${appeal.period_number}/${appeal.year}`;
  }
  return `Xếp loại chất lượng năm ${appeal.year}`;
}

export const RATING_LEVELS: Record<LevelCode, string> = {
  excellent: "Hoàn thành xuất sắc nhiệm vụ",
  good: "Hoàn thành tốt nhiệm vụ",
  pass: "Hoàn thành nhiệm vụ",
  fail: "Không hoàn thành nhiệm vụ",
};

export const CATALOG_STATE: Record<"draft" | "submitted" | "approved", { label: string; color: string }> = {
  draft: { label: "Bản nháp", color: "default" },
  submitted: { label: "Chờ phê duyệt", color: "gold" },
  approved: { label: "Đã phê duyệt", color: "green" },
};
