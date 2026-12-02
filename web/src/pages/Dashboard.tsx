// SPDX-License-Identifier: Apache-2.0
import { ClockCircleOutlined, ExclamationCircleOutlined, LineChartOutlined, TeamOutlined } from "@ant-design/icons";
import { Col, Row, Select, Skeleton, Table } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useState } from "react";
import { useDirectory } from "../app/directory";
import type { PageProps } from "../app/routes";
import { LevelBars } from "../components/LevelBars";
import { LoadError } from "../components/LoadError";
import { PageHead } from "../components/PageHead";
import { Panel } from "../components/Panel";
import { PeriodSelect } from "../components/PeriodSelect";
import { PersonCell } from "../components/PersonCell";
import { PersonDrawer } from "../components/PersonDrawer";
import { StatCard } from "../components/StatCard";
import { resultColumns } from "../components/tableColumns";
import { emptyText, pagination } from "../components/tablePresets";
import { TrendGrid } from "../components/TrendGrid";
import { useLiveVersion } from "../hooks/useLiveVersion";
import { useLoad } from "../hooks/useLoad";
import { useQueryParam } from "../hooks/useQueryParam";
import { pendingPeriod, periodName } from "../model/status";
import type { DashboardPerson, DashboardSummary, JobPosition, TrendRow } from "../model/types";
import { get } from "../services/api";
import { number, percent, points } from "../utils/format";

export function Dashboard({ go }: PageProps) {
  const { periods, current, officials, units, managing, config } = useDirectory();
  const version = useLiveVersion();
  const [periodParam, setPeriodParam] = useQueryParam("period");
  const [unitParam, setUnitParam] = useQueryParam("unit");
  const [positionParam, setPositionParam] = useQueryParam("position");
  const [opened, setOpened] = useState<number>();
  const fallback = pendingPeriod(periods, current);
  const periodId = periods.some((item) => item.id === Number(periodParam)) ? Number(periodParam) : fallback?.id;
  const period = periods.find((item) => item.id === periodId);
  const unit = units.has(Number(unitParam)) ? Number(unitParam) : undefined;
  const position = positionParam ? Number(positionParam) : undefined;
  const filters = `${unit ? `&unit=${unit}` : ""}${position ? `&job_position=${position}` : ""}`;
  const positions = useLoad(() => get<JobPosition[]>("job_positions?select=id,code,name&order=name"), []);
  const loaded = useLoad(async () => {
    if (!period) {
      return undefined;
    }
    const [summaries, people, trend] = await Promise.all([
      get<DashboardSummary[]>(`rpc/dashboard_summary?period=${period.id}${filters}`),
      get<DashboardPerson[]>(`rpc/dashboard_people?period=${period.id}${filters}`),
      get<TrendRow[]>(`rpc/dashboard_trend?year=${period.year}${filters}`),
    ]);
    return { summary: summaries[0], people, trend };
  }, [period?.id, filters, version]);

  if (loaded.error) {
    return <LoadError message={loaded.error} onRetry={loaded.reload} />;
  }
  const data = loaded.data;
  const loading = loaded.loading && !data;
  const summary = data?.summary;
  const state = summary?.closed ? "kết quả đã chốt" : "điểm tạm tính";
  const unscored = (summary?.officials ?? 0) - (summary?.scored ?? 0);
  const unitOptions = [...units.values()]
    .filter((item) => !managing.has(item.id))
    .sort((a, b) => (a.parent_id === null ? -1 : b.parent_id === null ? 1 : a.name.localeCompare(b.name, "vi")))
    .map((item) => ({ value: item.id, label: item.parent_id === null ? `${item.name} (cả cơ quan)` : item.name }));
  const breakdown = resultColumns<DashboardPerson>(config);
  const columns: ColumnsType<DashboardPerson> = [
    {
      title: "Công chức",
      key: "person",
      width: 400,
      fixed: "left",
      render: (_, row) => <PersonCell official={officials.get(row.official_id)} subtitle={units.get(row.unit_id)?.name} />,
      sorter: (a, b) => (officials.get(a.official_id)?.full_name ?? "").localeCompare(officials.get(b.official_id)?.full_name ?? "", "vi"),
    },
    breakdown[0]!,
    {
      title: "Công việc trễ hạn",
      key: "late",
      align: "center",
      width: 225,
      sorter: (a, b) => a.late_tasks - b.late_tasks,
      render: (_, row) => (
        <span className={row.late_tasks > 0 ? "late" : "muted"}>
          {row.late_tasks}/{row.tasks}
        </span>
      ),
    },
    ...breakdown.slice(1),
  ];

  return (
    <>
      <PageHead
        title="Bảng điều khiển"
        text={`Kết quả theo dõi, đánh giá ${period ? periodName(period).toLowerCase() : ""}, ${state}.`}
      >
        <Select
          allowClear
          placeholder="Cả cơ quan"
          value={unit}
          onChange={(id?: number) => setUnitParam(id === undefined ? null : String(id))}
          options={unitOptions}
          style={{ width: 260 }}
          aria-label="Đơn vị"
        />
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          placeholder="Mọi vị trí việc làm"
          value={position}
          onChange={(id?: number) => setPositionParam(id === undefined ? null : String(id))}
          options={(positions.data ?? []).map((item) => ({ value: item.id, label: item.name }))}
          style={{ width: 260 }}
          aria-label="Vị trí việc làm"
        />
        <PeriodSelect value={periodId} onChange={(id) => setPeriodParam(String(id))} />
      </PageHead>
      {!period ? (
        <Skeleton active />
      ) : (
        <Row gutter={[16, 16]}>
          <Col xs={24} xl={12}>
            <Row gutter={[16, 16]} className="stat-grid">
              <Col xs={12}>
                <StatCard
                  tone="teal"
                  icon={<TeamOutlined />}
                  label="Công chức"
                  value={number(summary?.officials ?? null, 0)}
                  loading={loading}
                  footer={unscored > 0 ? `${unscored} người chưa có điểm` : "tất cả đã có điểm"}
                />
              </Col>
              <Col xs={12}>
                <StatCard
                  tone="primary"
                  icon={<LineChartOutlined />}
                  label="Điểm trung bình"
                  value={points(summary?.average)}
                  loading={loading}
                  footer={state}
                />
              </Col>
              <Col xs={12}>
                <StatCard
                  tone="amber"
                  icon={<ClockCircleOutlined />}
                  label="Công việc trễ hạn"
                  value={percent(summary?.late_rate)}
                  loading={loading}
                  footer={`${number(summary?.late_tasks ?? null, 0)} trên ${number(summary?.tasks ?? null, 0)} công việc`}
                />
              </Col>
              <Col xs={12}>
                <StatCard
                  tone="red"
                  icon={<ExclamationCircleOutlined />}
                  label={`Dưới ${config.pass_from} điểm`}
                  value={number(summary?.below_pass ?? null, 0)}
                  loading={loading}
                  footer="ở mức không hoàn thành"
                />
              </Col>
            </Row>
          </Col>
          <Col xs={24} xl={12}>
            <Panel title={`Phân bố mức tương ứng với điểm, ${periodName(period).toLowerCase()}`}>
              {loading ? (
                <Skeleton active />
              ) : (
                <>
                  <LevelBars summary={summary} />
                  <p className="muted chart-note">
                    Ngưỡng {config.excellent_from}, {config.good_from}, {config.pass_from} điểm theo Điều 20, chưa phải xếp loại năm.
                  </p>
                </>
              )}
            </Panel>
          </Col>
          <Col span={24}>
            <Panel title={`Điểm trung bình từng phòng theo kỳ, năm ${period.year}`} extra={<span className="muted">Ô viền đứt là điểm tạm tính</span>}>
              {loading ? <Skeleton active /> : <TrendGrid rows={data?.trend ?? []} periods={periods.filter((item) => item.year === period.year)} units={units} />}
            </Panel>
          </Col>
          <Col span={24}>
            <Panel title="Điểm từng công chức" extra={<span className="muted">Bấm vào một người để xem bảng điểm từng công việc</span>} flush>
              <Table
                rowKey="official_id"
                loading={loading}
                dataSource={data?.people}
                columns={columns}
                pagination={pagination("công chức")}
                locale={emptyText("Không có công chức nào khớp bộ lọc")}
                scroll={{ x: 1765 }}
                rowClassName={() => "clickable"}
                onRow={(row) => ({ onClick: () => setOpened(row.official_id) })}
              />
            </Panel>
          </Col>
        </Row>
      )}
      <PersonDrawer
        person={opened === undefined ? undefined : officials.get(opened)}
        period={period}
        show="scores"
        version={version}
        go={go}
        onClose={() => setOpened(undefined)}
      />
    </>
  );
}
