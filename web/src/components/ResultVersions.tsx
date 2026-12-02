// SPDX-License-Identifier: Apache-2.0
import { DownloadOutlined, PrinterOutlined } from "@ant-design/icons";
import { App, Button, Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useState } from "react";
import { useDirectory } from "../app/directory";
import { nameOf } from "../app/people";
import { LEVELS, RATING_LEVELS } from "../model/status";
import type { LevelCode, ResultDocument } from "../model/types";
import { printAnnualForm, printMonthlyForm } from "../services/documents";
import { download } from "../services/files";
import { date, dateTime, points } from "../utils/format";
import { levelTag } from "./tableColumns";

export interface VersionRow {
  version: number;
  general_points?: number | null;
  result_points?: number | null;
  total?: number | null;
  score_level?: LevelCode | null;
  level?: LevelCode;
  decision_number?: string;
  decision_date?: string;
  at: string | null;
  by: number | null;
  appeal: number | null;
  reason: string | null;
}

interface Props {
  kind: "monthly" | "annual";
  official: number;
  period?: number;
  year?: number;
  rows: VersionRow[];
  documents: ResultDocument[];
  loading?: boolean;
  open: (appeal: number) => void;
  onPrinted: () => void;
}

export function ResultVersions({ kind, official, period, year, rows, documents, loading, open, onPrinted }: Props) {
  const { me, officials, config, personnel } = useDirectory();
  const { message } = App.useApp();
  const [printing, setPrinting] = useState(false);
  const latest = rows.reduce((top, row) => Math.max(top, row.version), 0);
  const monthly = kind === "monthly";

  async function print() {
    setPrinting(true);
    try {
      if (monthly) {
        await printMonthlyForm(period!, official);
      } else {
        await printAnnualForm(official, year!);
      }
      message.success(`Đã in phiếu ${monthly ? "Mẫu 01" : "Mẫu 02"} bản ${latest}.`);
      onPrinted();
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setPrinting(false);
    }
  }

  const head: ColumnsType<VersionRow> = [
    {
      title: "Phiên bản",
      key: "version",
      width: 125,
      render: (_, row) => (
        <div className="version-cell">
          <strong>Bản {row.version}</strong>
          {row.version === latest && <Tag color="blue">Hiện hành</Tag>}
        </div>
      ),
    },
  ];
  const values: ColumnsType<VersionRow> = monthly
    ? [
        { title: `Tiêu chí chung (${config.general_max})`, key: "general", align: "center", width: 180, render: (_, row) => points(row.general_points) },
        { title: `Kết quả (${config.result_max})`, key: "result", align: "center", width: 135, render: (_, row) => points(row.result_points) },
        {
          title: "Tổng (100)",
          key: "total",
          align: "center",
          width: 120,
          render: (_, row) => <strong className="score-total">{points(row.total)}</strong>,
        },
        {
          title: "Mức theo điểm",
          key: "level",
          align: "center",
          width: 180,
          render: (_, row) => levelTag(row.score_level ? LEVELS[row.score_level] : undefined),
        },
      ]
    : [
        {
          title: "Mức xếp loại",
          key: "level",
          width: 260,
          render: (_, row) => (row.level ? RATING_LEVELS[row.level] : "–"),
        },
        {
          title: "Quyết định",
          key: "decision",
          width: 200,
          render: (_, row) => (
            <div className="cell-stack left-stack">
              <span>Số {row.decision_number}</span>
              <span className="muted">ngày {date(row.decision_date)}</span>
            </div>
          ),
        },
      ];
  const tail: ColumnsType<VersionRow> = [
    {
      title: "Người quyết định",
      key: "by",
      render: (_, row) =>
        row.by ? (
          <div className="cell-stack left-stack">
            <span>{nameOf(officials, row.by)}</span>
            {row.at && <span className="muted">{dateTime(row.at)}</span>}
          </div>
        ) : (
          <span>Tổng hợp và khóa kết quả tháng</span>
        ),
    },
    {
      title: monthly ? "Phiếu Mẫu 01" : "Phiếu Mẫu 02",
      key: "document",
      align: "center",
      width: 140,
      render: (_, row) => {
        const document = documents.find((item) => item.version === row.version);
        if (document) {
          return (
            <Button size="small" icon={<DownloadOutlined />} onClick={() => void download(document.file_id)}>
              Tải về
            </Button>
          );
        }
        const canPrint = row.version === latest && (personnel || row.by === me.id);
        return canPrint ? (
          <Button size="small" type="primary" icon={<PrinterOutlined />} loading={printing} onClick={() => void print()}>
            In phiếu
          </Button>
        ) : (
          <span className="muted">Chưa in</span>
        );
      },
    },
  ];

  return (
    <Table
      rowKey="version"
      className="version-table"
      loading={loading}
      tableLayout="fixed"
      dataSource={[...rows].sort((a, b) => b.version - a.version)}
      columns={[...head, ...values, ...tail]}
      pagination={false}
      scroll={{ x: 1040 }}
      expandable={{
        showExpandColumn: false,
        expandedRowKeys: rows.filter((row) => row.reason || row.appeal).map((row) => row.version),
        expandedRowRender: (row) => (
          <div className="version-reason">
            {row.appeal ? (
              <>
                Lý do, khi giải quyết <a onClick={() => open(row.appeal!)}>kiến nghị số {row.appeal}</a>:{" "}
              </>
            ) : (
              "Ghi chú: "
            )}
            <span className="form-text">{row.reason}</span>
          </div>
        ),
      }}
    />
  );
}
