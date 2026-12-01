// SPDX-License-Identifier: Apache-2.0
import { Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import { REQUEST_STATUS, requestStatusOf } from "../model/status";
import type { Official, WorkRequest } from "../model/types";
import { date, number } from "../utils/format";
import { PersonCell } from "./PersonCell";

export function requestColumns(officials?: Map<number, Official>): ColumnsType<WorkRequest> {
  return [
    { title: "Số", dataIndex: "id", width: 80, align: "center" },
    ...(officials
      ? [
          {
            title: "Người đề xuất",
            key: "official",
            width: 230,
            render: (_: unknown, request: WorkRequest) => <PersonCell official={officials.get(request.official_id)} />,
          },
        ]
      : []),
    {
      title: "Công việc và sản phẩm",
      key: "title",
      render: (_, request) => (
        <div className="cell-task">
          <div className="task-title">
            <span className="clip" title={request.title}>
              {request.title}
            </span>
          </div>
          <div className="task-output clip">
            {number(request.quantity, 2)} {request.output}
          </div>
        </div>
      ),
    },
    { title: "Hạn", key: "due", width: 130, align: "center", render: (_, request) => date(request.due_on) },
    {
      title: "Ngày lập",
      key: "created",
      width: 130,
      align: "center",
      render: (_, request) => date(request.created_at),
    },
    {
      title: "Trạng thái",
      key: "status",
      width: 150,
      align: "center",
      render: (_, request) => {
        const state = REQUEST_STATUS[requestStatusOf(request)];
        return <Tag color={state.color}>{state.label}</Tag>;
      },
    },
  ];
}
