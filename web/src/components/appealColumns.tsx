// SPDX-License-Identifier: Apache-2.0
import { Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import { nameOf } from "../app/people";
import { APPEAL_ORDER, APPEAL_STATE, appealStateOf, appealSubject } from "../model/status";
import type { AppealCase, Official } from "../model/types";
import { date, dueNote } from "../utils/format";
import { PersonCell } from "./PersonCell";

interface Options {
  day: string;
  officials: Map<number, Official>;
  show: "official" | "resolver";
}

export function appealColumns({ day, officials, show }: Options): ColumnsType<AppealCase> {
  const person: ColumnsType<AppealCase> =
    show === "official"
      ? [
          {
            title: "Người kiến nghị",
            key: "official",
            width: 240,
            sorter: (a, b) => nameOf(officials, a.official_id).localeCompare(nameOf(officials, b.official_id), "vi"),
            render: (_, appeal) => <PersonCell official={officials.get(appeal.official_id)} />,
          },
        ]
      : [];
  const resolver: ColumnsType<AppealCase> =
    show === "resolver"
      ? [
          {
            title: "Người giải quyết",
            key: "resolver",
            width: 180,
            render: (_, appeal) => nameOf(officials, appeal.responded_by ?? appeal.resolver_id),
          },
        ]
      : [];
  return [
    { title: "Số", dataIndex: "id", align: "center", width: 80, sorter: (a, b) => a.id - b.id },
    ...person,
    {
      title: "Kiến nghị về",
      key: "subject",
      render: (_, appeal) => (
        <div className="cell-task">
          <div className="task-title">{appealSubject(appeal)}</div>
          <div className="task-output clip" title={appeal.content}>
            {appeal.content}
          </div>
        </div>
      ),
    },
    ...resolver,
    {
      title: "Ngày gửi",
      key: "received",
      align: "center",
      width: 140,
      sorter: (a, b) => a.received_on.localeCompare(b.received_on),
      render: (_, appeal) => (appeal.opened_at ? date(appeal.received_on) : <span className="muted">–</span>),
    },
    {
      title: "Hạn giải quyết",
      key: "due",
      align: "center",
      width: 160,
      sorter: (a, b) => a.due_on.localeCompare(b.due_on),
      render: (_, appeal) => {
        if (!appeal.opened_at) {
          return <span className="muted">–</span>;
        }
        const note = appeal.status === "open" ? dueNote(appeal.due_on, day) : undefined;
        return (
          <div className="cell-stack">
            <span>{date(appeal.due_on)}</span>
            {note && <span className={note.late ? "late" : "left"}>{note.text}</span>}
          </div>
        );
      },
    },
    {
      title: "Trạng thái",
      key: "state",
      align: "center",
      width: 160,
      sorter: (a, b) => APPEAL_ORDER.indexOf(appealStateOf(a, day)) - APPEAL_ORDER.indexOf(appealStateOf(b, day)),
      render: (_, appeal) => {
        const state = APPEAL_STATE[appealStateOf(appeal, day)];
        return <Tag color={state.color}>{state.label}</Tag>;
      },
    },
  ];
}
