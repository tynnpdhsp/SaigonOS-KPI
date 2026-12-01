// SPDX-License-Identifier: Apache-2.0
const ZONE = "Asia/Ho_Chi_Minh";

export function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date());
}

export function longToday(): string {
  const text = new Intl.DateTimeFormat("vi-VN", {
    timeZone: ZONE,
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date());
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export function dueNote(due: string, day = today()): { text: string; late: boolean } {
  const left = daysBetween(day, due);
  if (left > 0) {
    return { text: `còn ${left} ngày`, late: false };
  }
  return left === 0 ? { text: "hạn hôm nay", late: false } : { text: `trễ ${-left} ngày`, late: true };
}

export function date(value: string | null | undefined): string {
  if (!value) {
    return "";
  }
  const [year, month, day] = value.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

export function dateTime(value: string): string {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: ZONE,
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(value));
}

export function number(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined) {
    return "–";
  }
  return value.toLocaleString("vi-VN", { minimumFractionDigits: 0, maximumFractionDigits: digits });
}

export function points(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return "–";
  }
  return value.toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function percent(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return "–";
  }
  return `${(value * 100).toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}
