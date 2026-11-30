// SPDX-License-Identifier: Apache-2.0
import { Segmented } from "antd";
import { STATUS, STATUS_ORDER, type Status } from "../model/status";

export type StatusChoice = Status | "all";

const ALWAYS = new Set<Status>(["open", "rework", "overdue", "waiting", "approved"]);

export function statusChoice(value: string | null): StatusChoice {
  return STATUS_ORDER.includes(value as Status) ? (value as Status) : "all";
}

interface Props {
  counts: Record<Status, number>;
  value: StatusChoice;
  onChange: (value: StatusChoice) => void;
}

export function StatusFilter({ counts, value, onChange }: Props) {
  const total = STATUS_ORDER.reduce((sum, status) => sum + counts[status], 0);
  const options = [
    { value: "all" as StatusChoice, label: `Tất cả (${total})` },
    ...STATUS_ORDER.filter((status) => counts[status] > 0 || ALWAYS.has(status)).map((status) => ({
      value: status as StatusChoice,
      label: `${STATUS[status].label} (${counts[status]})`,
    })),
  ];
  return (
    <div className="status-filter">
      <Segmented options={options} value={value} onChange={(choice) => onChange(choice as StatusChoice)} />
    </div>
  );
}
