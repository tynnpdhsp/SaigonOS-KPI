// SPDX-License-Identifier: Apache-2.0
import { Timeline } from "antd";
import type { ReactNode } from "react";
import { nameOf } from "../app/people";
import type { Assignment, Official, WorkAction } from "../model/types";
import { dateTime, number } from "../utils/format";

interface Event {
  key: string;
  at: string;
  who: string;
  text: ReactNode;
  color: string;
}

function describe(
  action: WorkAction,
  task: Assignment,
  officials: Map<number, Official>,
): Pick<Event, "text" | "color"> {
  const details = (label: string, value: string | null) =>
    value && <div className="history-note">{`${label}: ${value}`}</div>;
  switch (action.kind) {
    case "report":
      return {
        color: "blue",
        text: (
          <>
            <strong>Báo xong</strong> {number(action.completed_quantity, 2)} {task.output}
            {action.files.length > 0 && `, kèm ${action.files.length} file`}
            {details("Ghi chú", action.note)}
          </>
        ),
      };
    case "unable":
      return {
        color: "red",
        text: (
          <>
            <strong>Báo không làm được</strong>
            {details("Lý do", action.reason)}
          </>
        ),
      };
    case "review":
      return {
        color: action.outcome === "approve" ? "green" : "orange",
        text: (
          <>
            <strong>{action.outcome === "approve" ? "Duyệt đạt" : "Yêu cầu làm lại"}</strong>
            {details(action.outcome === "approve" ? "Nhận xét" : "Lý do", action.reason)}
            {details("Chậm do nguyên nhân khách quan", action.delay_excuse)}
            {details("Làm lại do nguyên nhân khách quan", action.quality_excuse)}
          </>
        ),
      };
    case "handle":
      return action.outcome === "transfer"
        ? {
            color: "gray",
            text: (
              <>
                <strong>Chuyển công việc</strong> cho {nameOf(officials, action.new_official_id)}
                {details("Ghi chú", action.reason)}
              </>
            ),
          }
        : {
            color: "blue",
            text: (
              <>
                <strong>Giữ người làm</strong>
                {details("Lý do", action.reason)}
              </>
            ),
          };
    default:
      return { color: "gray", text: action.kind };
  }
}

export function TaskHistory({
  task,
  actions,
  officials,
}: {
  task: Assignment;
  actions: WorkAction[];
  officials: Map<number, Official>;
}) {
  const events: Event[] = [
    {
      key: "assigned",
      at: task.assigned_at,
      who: nameOf(officials, task.assigned_by),
      color: "gray",
      text: <strong>Giao công việc</strong>,
    },
  ];
  if (task.opened_at) {
    events.push({
      key: "opened",
      at: task.opened_at,
      who: "Hệ thống",
      color: "gray",
      text: "Gửi công việc cho người thực hiện",
    });
  }
  for (const action of actions) {
    events.push({
      key: `action-${action.id}`,
      at: action.committed_at ?? action.saved_at,
      who: nameOf(officials, action.actor_id),
      ...describe(action, task, officials),
    });
  }
  return (
    <Timeline
      className="history"
      items={events.map((event) => ({
        key: event.key,
        color: event.color,
        children: (
          <div className="history-item">
            <div className="history-meta">
              <span>{dateTime(event.at)}</span>
              <span>{event.who}</span>
            </div>
            <div>{event.text}</div>
          </div>
        ),
      }))}
    />
  );
}
