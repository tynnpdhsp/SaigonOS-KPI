// SPDX-License-Identifier: Apache-2.0
import { Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import { KIND } from "../model/status";
import type { TaskScore } from "../model/types";
import { date, number, percent } from "../utils/format";
import { emptyText } from "./tablePresets";

interface Props {
  rows: TaskScore[];
  loading?: boolean;
  summary?: boolean;
  open?: (id: number) => void;
}

const centered = { align: "center" as const };

export function ScoreSheet({ rows, loading, summary, open }: Props) {
  const columns: ColumnsType<TaskScore> = [
    {
      title: "Giao nhiệm vụ",
      children: [
        {
          title: "(2) Công việc",
          key: "title",
          fixed: "left",
          width: 300,
          render: (_, row) => (
            <div className="cell-task">
              <div className="task-title">
                <span className="clip" title={row.title}>
                  {open ? <a onClick={() => open(row.id)}>{row.title}</a> : row.title}
                </span>
                {row.kind !== "planned" && <Tag className="task-kind">{KIND[row.kind]}</Tag>}
                {row.transferred && <Tag className="task-kind">Đã chuyển</Tag>}
              </div>
            </div>
          ),
        },
        { title: "(3) Hạn", key: "due", width: 110, ...centered, render: (_, row) => date(row.due_on) },
        {
          title: "(4) Sản phẩm",
          key: "output",
          width: 150,
          render: (_, row) => (
            <span className="clip" title={row.output}>
              {row.output}
            </span>
          ),
        },
        {
          title: "(5) Hệ số",
          key: "coefficient",
          width: 85,
          ...centered,
          render: (_, row) => number(row.effective_coefficient, 2),
        },
        {
          title: "(6) Số lượng",
          key: "quantity",
          width: 110,
          ...centered,
          render: (_, row) => number(row.quantity, 2),
        },
        { title: "(7) Quy đổi", key: "assigned", width: 100, ...centered, render: (_, row) => number(row.assigned, 2) },
      ],
    },
    {
      title: "Số lượng",
      children: [
        {
          title: "(8) Hoàn thành",
          key: "done",
          width: 130,
          ...centered,
          render: (_, row) => number(row.completed_quantity ?? 0, 2),
        },
        {
          title: "(9) Quy đổi",
          key: "completed",
          width: 100,
          ...centered,
          render: (_, row) => number(row.completed, 2),
        },
      ],
    },
    {
      title: "Tiến độ",
      children: [
        {
          title: "(10) Ngày xong",
          key: "completed_on",
          width: 130,
          ...centered,
          render: (_, row) => date(row.completed_on) || "–",
        },
        {
          title: "(11) Ngày chậm",
          key: "late",
          width: 125,
          ...centered,
          render: (_, row) => number(row.late_days, 0),
        },
        {
          title: "(12) Đạt",
          key: "on_time",
          width: 80,
          ...centered,
          render: (_, row) => number(row.on_time, 2),
        },
      ],
    },
    {
      title: "Chất lượng",
      children: [
        {
          title: "(13) Làm lại",
          key: "rework",
          width: 105,
          ...centered,
          render: (_, row) => number(row.rework_count, 0),
        },
        {
          title: "(14) Đạt",
          key: "quality",
          width: 80,
          ...centered,
          render: (_, row) => number(row.quality, 2),
        },
      ],
    },
  ];
  const total = (field: "assigned" | "completed" | "on_time" | "quality") =>
    rows.reduce((sum, row) => sum + Number(row[field]), 0);
  const assigned = total("assigned");
  const ratio = (value: number) => (assigned > 0 ? percent(value / assigned) : "–");
  return (
    <Table
      className="score-sheet"
      rowKey="id"
      size="middle"
      bordered
      loading={loading}
      dataSource={rows}
      columns={columns}
      pagination={false}
      locale={emptyText("Chưa có công việc nào trong kỳ")}
      scroll={{ x: "max-content" }}
      summary={
        summary && rows.length
          ? () => (
              <Table.Summary>
                <Table.Summary.Row className="sheet-total">
                  <Table.Summary.Cell index={0} colSpan={5}>
                    Tổng cộng
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={5} align="center">
                    {number(assigned, 2)}
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={6} />
                  <Table.Summary.Cell index={7} align="center">
                    {number(total("completed"), 2)}
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={8} colSpan={2} />
                  <Table.Summary.Cell index={10} align="center">
                    {number(total("on_time"), 2)}
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={11} />
                  <Table.Summary.Cell index={12} align="center">
                    {number(total("quality"), 2)}
                  </Table.Summary.Cell>
                </Table.Summary.Row>
                <Table.Summary.Row className="sheet-ratio">
                  <Table.Summary.Cell index={0} colSpan={7}>
                    Tỷ lệ so với số lượng giao quy đổi
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={7} align="center">
                    a = {ratio(total("completed"))}
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={8} colSpan={2} />
                  <Table.Summary.Cell index={10} align="center">
                    c = {ratio(total("on_time"))}
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={11} />
                  <Table.Summary.Cell index={12} align="center">
                    b = {ratio(total("quality"))}
                  </Table.Summary.Cell>
                </Table.Summary.Row>
              </Table.Summary>
            )
          : undefined
      }
    />
  );
}
