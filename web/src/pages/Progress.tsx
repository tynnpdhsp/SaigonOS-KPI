// SPDX-License-Identifier: Apache-2.0
import { ClockCircleOutlined, ExclamationCircleOutlined, FileTextOutlined, WarningOutlined } from "@ant-design/icons";
import { Col, Row, Select, Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useState } from "react";
import { useDirectory } from "../app/directory";
import type { PageProps } from "../app/routes";
import { LoadError } from "../components/LoadError";
import { PageHead } from "../components/PageHead";
import { Panel } from "../components/Panel";
import { PersonCell } from "../components/PersonCell";
import { PersonDrawer } from "../components/PersonDrawer";
import { StatCard } from "../components/StatCard";
import { Strip } from "../components/Strip";
import { emptyText, pagination } from "../components/tablePresets";
import { useLiveVersion } from "../hooks/useLiveVersion";
import { useLoad } from "../hooks/useLoad";
import { useQueryParam } from "../hooks/useQueryParam";
import { periodName } from "../model/status";
import type { Indicator } from "../model/types";
import { get } from "../services/api";
import { points } from "../utils/format";

export function Progress({ go }: PageProps) {
  const { periods, current, officials, units, managing, config, personnel, leader } = useDirectory();
  const version = useLiveVersion();
  const [periodParam, setPeriodParam] = useQueryParam("period");
  const [opened, setOpened] = useState<number>();
  const [unitParam, setUnitParam] = useQueryParam("unit");
  const unit = units.has(Number(unitParam)) ? Number(unitParam) : undefined;
  const open = periods.filter((period) => period.status === "open");
  const fallback = current?.status === "open" ? current : open.at(-1);
  const periodId = open.some((item) => item.id === Number(periodParam)) ? Number(periodParam) : fallback?.id;
  const period = open.find((item) => item.id === periodId);
  const loaded = useLoad(
    () => (periodId ? get<Indicator[]>(`rpc/leading_indicators?period=${periodId}`) : Promise.resolve([])),
    [periodId, version],
  );

  if (loaded.error) {
    return <LoadError message={loaded.error} onRetry={loaded.reload} />;
  }
  const inside = (id: number, root: number): boolean => {
    for (let current: number | null | undefined = id; current !== null && current !== undefined; current = units.get(current)?.parent_id) {
      if (current === root) {
        return true;
      }
    }
    return false;
  };
  const rows = [...(loaded.data ?? [])].filter((row) => unit === undefined || inside(row.unit_id, unit)).sort(
    (a, b) => Number(b.at_risk) - Number(a.at_risk) || b.overdue - a.overdue || (a.projected ?? 101) - (b.projected ?? 101),
  );
  const loading = loaded.loading && !loaded.data;
  const total = (field: "open_tasks" | "due_soon" | "overdue" | "waiting") => rows.reduce((sum, row) => sum + row[field], 0);
  const risky = rows.filter((row) => row.at_risk).length;
  const count = (value: number, tone: "late" | "left") => (value > 0 ? <span className={tone}>{value}</span> : <span className="muted">0</span>);

  const columns: ColumnsType<Indicator> = [
    {
      title: "Công chức",
      key: "person",
      width: 300,
      render: (_, row) => <PersonCell official={officials.get(row.official_id)} />,
    },
    {
      title: "Nguy cơ",
      key: "risk",
      align: "center",
      width: 160,
      render: (_, row) =>
        row.at_risk ? (
          <Tag color="red" icon={<WarningOutlined />}>
            Dưới {config.pass_from} điểm
          </Tag>
        ) : (
          <span className="muted">–</span>
        ),
    },
    {
      title: "Điểm dự báo",
      dataIndex: "projected",
      align: "center",
      width: 160,
      sorter: (a, b) => (a.projected ?? 101) - (b.projected ?? 101),
      render: (value: number | null) => (value === null ? <span className="muted">chưa đủ dữ liệu</span> : points(value)),
    },
    {
      title: "Trễ hạn",
      dataIndex: "overdue",
      align: "center",
      width: 125,
      sorter: (a, b) => a.overdue - b.overdue,
      render: (value: number) => count(value, "late"),
    },
    { title: "Sắp tới hạn", dataIndex: "due_soon", align: "center", width: 135, render: (value: number) => count(value, "left") },
    { title: "Đang làm", dataIndex: "open_tasks", align: "center", width: 105 },
    { title: "Chờ duyệt", dataIndex: "waiting", align: "center", width: 110 },
  ];

  return (
    <>
      <PageHead
        title="Theo dõi tiến độ"
        text="Tiến độ công việc và điểm dự báo của kỳ chưa tổng hợp và khóa."
      >
        {(personnel || leader) && (
          <Select
            allowClear
            placeholder="Cả cơ quan"
            value={unit}
            onChange={(id?: number) => setUnitParam(id === undefined ? null : String(id))}
            options={[...units.values()].filter((item) => !managing.has(item.id)).map((item) => ({ value: item.id, label: item.name }))}
            style={{ width: 260 }}
            aria-label="Đơn vị"
          />
        )}
        <Select
          value={periodId}
          onChange={(id: number) => setPeriodParam(String(id))}
          options={[...open].reverse().map((item) => ({ value: item.id, label: periodName(item) }))}
          style={{ width: 170 }}
          aria-label="Kỳ đánh giá"
        />
      </PageHead>
      <Row gutter={[16, 16]}>
        <Col xs={12} xl={6}>
          <StatCard tone="blue" icon={<FileTextOutlined />} label="Công việc đang làm" value={total("open_tasks")} loading={loading} footer={`${total("waiting")} công việc chờ duyệt`} />
        </Col>
        <Col xs={12} xl={6}>
          <StatCard tone="amber" icon={<ClockCircleOutlined />} label="Hạn trong 3 ngày" value={total("due_soon")} loading={loading} footer="tính cả hôm nay" />
        </Col>
        <Col xs={12} xl={6}>
          <StatCard tone="red" icon={<ExclamationCircleOutlined />} label="Trễ hạn, chưa xong" value={total("overdue")} loading={loading} footer="đã qua hạn, chưa báo xong" />
        </Col>
        <Col xs={12} xl={6}>
          <StatCard
            tone="red"
            icon={<WarningOutlined />}
            label={`Nguy cơ dưới ${config.pass_from} điểm`}
            value={risky}
            loading={loading}
            footer={`trên ${rows.length} công chức`}
          />
        </Col>
        <Col span={24}>
          <Strip>Điểm dự báo tính như kỳ kết thúc hôm nay, chỉ xét công việc đã có kết quả và công việc quá hạn chưa xong.</Strip>
        </Col>
        <Col span={24}>
          <Panel title={period ? periodName(period) : "Không có kỳ đang mở"} extra={<span className="muted">Bấm vào một người để xem công việc</span>} flush>
            <Table
              rowKey="official_id"
              loading={loading}
              dataSource={rows}
              columns={columns}
              pagination={pagination("công chức")}
              locale={emptyText("Không có công chức nào")}
              scroll={{ x: 1095 }}
              rowClassName={(row) => (row.at_risk ? "clickable needs-me" : "clickable")}
              onRow={(row) => ({ onClick: () => setOpened(row.official_id) })}
            />
          </Panel>
        </Col>
      </Row>
      <PersonDrawer
        person={opened === undefined ? undefined : officials.get(opened)}
        period={period}
        show="tasks"
        version={version}
        go={go}
        onClose={() => setOpened(undefined)}
      />
    </>
  );
}
