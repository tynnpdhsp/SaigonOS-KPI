// SPDX-License-Identifier: Apache-2.0
import { Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import { KIND, type Level, shownLevel, STATUS, STATUS_ORDER, statusOf } from "../model/status";
import type { Assignment, Config, Official, Score } from "../model/types";
import { date, dueNote, number, percent, points } from "../utils/format";
import { PersonCell } from "./PersonCell";

const ACTIVE = new Set(["open", "rework", "overdue"]);

interface TaskOptions {
  day: string;
  officials?: Map<number, Official>;
}

export function taskColumns({ day, officials }: TaskOptions): ColumnsType<Assignment> {
  const person: ColumnsType<Assignment> = officials
    ? [
        {
          title: "Người thực hiện",
          key: "official",
          width: 230,
          sorter: (a, b) =>
            (officials.get(a.official_id)?.full_name ?? "").localeCompare(officials.get(b.official_id)?.full_name ?? "", "vi"),
          render: (_, task) => <PersonCell official={officials.get(task.official_id)} />,
        },
      ]
    : [];
  return [
    ...person,
    {
      title: "Công việc và sản phẩm",
      key: "title",
      render: (_, task) => (
        <div className="cell-task">
          <div className="task-title">
            <span className="clip" title={task.title}>
              {task.title}
            </span>
            {task.kind !== "planned" && <Tag className="task-kind">{KIND[task.kind]}</Tag>}
          </div>
          <div className="task-output clip" title={task.output}>
            {task.output}
          </div>
        </div>
      ),
    },
    {
      title: "Trạng thái",
      key: "status",
      align: "center",
      width: 130,
      sorter: (a, b) => STATUS_ORDER.indexOf(statusOf(a, day)) - STATUS_ORDER.indexOf(statusOf(b, day)),
      render: (_, task) => {
        const status = STATUS[statusOf(task, day)];
        return <Tag color={status.color}>{status.label}</Tag>;
      },
    },
    {
      title: "Hạn",
      key: "due",
      align: "center",
      width: 150,
      sorter: (a, b) => a.due_on.localeCompare(b.due_on),
      render: (_, task) => {
        const note = ACTIVE.has(statusOf(task, day)) ? dueNote(task.due_on, day) : undefined;
        return (
          <div className="cell-stack">
            <span>{date(task.due_on)}</span>
            {note && <span className={note.late ? "late" : "left"}>{note.text}</span>}
          </div>
        );
      },
    },
    {
      title: "Hoàn thành",
      key: "done",
      align: "center",
      width: 150,
      render: (_, task) => (
        <div className="cell-stack">
          <span>
            {number(task.completed_quantity ?? 0, 2)} / {number(task.quantity, 2)}
          </span>
          {task.completed_on && <span className="muted">ngày {date(task.completed_on)}</span>}
        </div>
      ),
    },
    {
      title: "Hệ số",
      key: "coefficient",
      align: "center",
      width: 100,
      sorter: (a, b) => a.coefficient * a.share - b.coefficient * b.share,
      render: (_, task) => number(task.coefficient * task.share, 2),
    },
    {
      title: "Làm lại",
      dataIndex: "rework_count",
      align: "center",
      width: 120,
      sorter: (a, b) => a.rework_count - b.rework_count,
      render: (count: number) => (count > 0 ? <Tag color="orange">{count} lần</Tag> : <span className="muted">0</span>),
    },
  ];
}

export function levelTag(level: Level | undefined) {
  return level ? <Tag color={level.color}>{level.label}</Tag> : <span className="muted">–</span>;
}

function byScore<T extends Score>(field: keyof Score) {
  return (a: T, b: T) => ((a[field] as number | null) ?? -1) - ((b[field] as number | null) ?? -1);
}

export function resultColumns<T extends Score>(config: Config): ColumnsType<T> {
  return [
    {
      title: "Tổng (100)",
      key: "total",
      align: "center",
      width: 130,
      sorter: byScore<T>("total"),
      render: (_, row) => <strong className="score-total">{points(row.total)}</strong>,
    },
    {
      title: "Mức theo điểm",
      key: "level",
      align: "center",
      width: 210,
      render: (_, row) => levelTag(shownLevel(row, config)),
    },
    { title: "Số lượng (a)", dataIndex: "a", align: "center", width: 165, render: percent, sorter: byScore<T>("a") },
    { title: "Chất lượng (b)", dataIndex: "b", align: "center", width: 180, render: percent, sorter: byScore<T>("b") },
    { title: "Tiến độ (c)", dataIndex: "c", align: "center", width: 155, render: percent, sorter: byScore<T>("c") },
    {
      title: `Kết quả (${config.result_max})`,
      dataIndex: "result_points",
      align: "center",
      width: 165,
      render: points,
      sorter: byScore<T>("result_points"),
    },
    {
      title: `Tiêu chí chung (${config.general_max})`,
      dataIndex: "general_points",
      align: "center",
      width: 215,
      render: points,
      sorter: byScore<T>("general_points"),
    },
  ];
}
