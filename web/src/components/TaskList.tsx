// SPDX-License-Identifier: Apache-2.0
import { Empty, Skeleton, Tag } from "antd";
import { KIND, STATUS, type Status, statusOf } from "../model/status";
import type { Assignment } from "../model/types";
import { date, dueNote, number, today } from "../utils/format";

const ACTIVE = new Set<Status>(["open", "rework", "overdue"]);
const URGENCY: Status[] = ["overdue", "rework", "open", "draft", "waiting", "unable", "approved", "transferred"];

export function byUrgency(tasks: Assignment[], day = today()): Assignment[] {
  return [...tasks].sort(
    (a, b) =>
      URGENCY.indexOf(statusOf(a, day)) - URGENCY.indexOf(statusOf(b, day)) || a.due_on.localeCompare(b.due_on),
  );
}

export function TaskList({ tasks, loading }: { tasks: Assignment[]; loading?: boolean }) {
  const day = today();
  if (loading) {
    return <Skeleton active paragraph={{ rows: 6 }} />;
  }
  if (!tasks.length) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có công việc nào trong kỳ" />;
  }
  return (
    <div className="task-list">
      {tasks.map((task) => {
        const status = statusOf(task, day);
        const note = ACTIVE.has(status) ? dueNote(task.due_on, day) : undefined;
        return (
          <div className="task-row" key={task.id}>
            <span className="task-dot" style={{ background: STATUS[status].dot }} />
            <div className="task-main">
              <div className="task-title">
                <span className="clip" title={task.title}>
                  {task.title}
                </span>
                {task.kind !== "planned" && <Tag className="task-kind">{KIND[task.kind]}</Tag>}
              </div>
              <div className="task-meta">
                <span>{task.output}</span>
                <span>Hệ số {number(task.coefficient * task.share, 2)}</span>
                <span>Số lượng {number(task.quantity, 2)}</span>
              </div>
            </div>
            <div className="task-side">
              <Tag color={STATUS[status].color}>{STATUS[status].label}</Tag>
              <div className="task-due">
                Hạn {date(task.due_on)}
                {note && <span className={note.late ? "late" : "left"}>{note.text}</span>}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
