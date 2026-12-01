// SPDX-License-Identifier: Apache-2.0
import { FallOutlined, LineChartOutlined, RiseOutlined, TrophyOutlined } from "@ant-design/icons";
import { Col, Row, Skeleton, Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useDirectory } from "../app/directory";
import type { PageProps } from "../app/routes";
import { LoadError } from "../components/LoadError";
import { PeriodSelect } from "../components/PeriodSelect";
import { PageHead } from "../components/PageHead";
import { Panel } from "../components/Panel";
import { ScoreChart } from "../components/ScoreChart";
import { ScoreSheet } from "../components/ScoreSheet";
import { StatCard } from "../components/StatCard";
import { resultColumns } from "../components/tableColumns";
import { emptyText } from "../components/tablePresets";
import { useLiveVersion } from "../hooks/useLiveVersion";
import { useLoad } from "../hooks/useLoad";
import { useQueryParam } from "../hooks/useQueryParam";
import { levelOf, periodName } from "../model/status";
import type { Period, Score, TaskScore } from "../model/types";
import { get } from "../services/api";
import { points } from "../utils/format";

type Row = Score & { period: Period };

export function MyScores({ go }: PageProps) {
  const { me, periods, current, config } = useDirectory();
  const version = useLiveVersion();
  const [periodParam, setPeriodParam] = useQueryParam("period");
  const sheetPeriod = periods.some((item) => item.id === Number(periodParam)) ? Number(periodParam) : current?.id;
  const sheet = useLoad(
    () =>
      sheetPeriod
        ? get<TaskScore[]>(`assignment_scores?official_id=eq.${me.id}&period_id=eq.${sheetPeriod}&order=due_on,id`)
        : Promise.resolve([]),
    [sheetPeriod, version],
  );
  const year = current?.year ?? periods.at(-1)?.year;
  const shown = periods.filter((period) => period.year === year && (!current || period.due_from <= current.due_to));
  const loaded = useLoad(async () => {
    const closed = await get<Score[]>(`period_results?official_id=eq.${me.id}`);
    const open = await Promise.all(
      shown
        .filter((period) => period.status === "open")
        .map(async (period) => {
          const scores = await get<Score[]>(`rpc/period_scores?period=${period.id}`);
          const row = scores.find((item) => item.official_id === me.id);
          return row ? { ...row, period_id: period.id } : undefined;
        }),
    );
    const byPeriod = new Map<number, Score>();
    for (const row of [...closed, ...open]) {
      if (row?.period_id !== undefined) {
        byPeriod.set(row.period_id, row);
      }
    }
    return shown.flatMap((period): Row[] => {
      const row = byPeriod.get(period.id);
      return row ? [{ ...row, period }] : [];
    });
  }, [version]);

  if (loaded.error) {
    return <LoadError message={loaded.error} onRetry={loaded.reload} />;
  }

  const rows = loaded.data;
  const loading = loaded.loading && !rows;
  const final = (rows ?? []).filter((row) => row.period.status === "closed" && row.total !== null);
  const average = final.length ? final.reduce((sum, row) => sum + (row.total ?? 0), 0) / final.length : null;
  const best = final.reduce<Row | undefined>((top, row) => (!top || (row.total ?? 0) > (top.total ?? 0) ? row : top), undefined);
  const worst = final.reduce<Row | undefined>((low, row) => (!low || (row.total ?? 0) < (low.total ?? 0) ? row : low), undefined);
  const level = levelOf(average, config);
  const columns: ColumnsType<Row> = [
    { title: "Kỳ", key: "period", width: 140, render: (_, row) => <strong>{periodName(row.period)}</strong> },
    {
      title: "Trạng thái",
      key: "status",
      align: "center",
      width: 120,
      render: (_, row) => (row.period.status === "closed" ? <Tag color="green">Đã chốt</Tag> : <Tag color="blue">Tạm tính</Tag>),
    },
    ...resultColumns<Row>(config),
  ];

  return (
    <>
      <PageHead title="Điểm của tôi" text={`Điểm từng kỳ của năm ${year ?? ""}. Kỳ đã chốt giữ nguyên điểm, kỳ chưa chốt là điểm tạm tính.`} />
      <Row gutter={[16, 16]}>
        <Col xs={12} xl={6}>
          <StatCard tone="primary" icon={<LineChartOutlined />} label="Trung bình các tháng đã chốt" value={points(average)} loading={loading} footer={`${final.length} tháng đã chốt`} />
        </Col>
        <Col xs={12} xl={6}>
          <StatCard tone="teal" icon={<TrophyOutlined />} label="Mức theo điểm trung bình" value={level?.label ?? "–"} loading={loading} footer="mức xếp loại năm do lãnh đạo quyết định" />
        </Col>
        <Col xs={12} xl={6}>
          <StatCard tone="blue" icon={<RiseOutlined />} label="Tháng cao nhất" value={points(best?.total)} loading={loading} footer={best ? periodName(best.period) : "chưa có"} />
        </Col>
        <Col xs={12} xl={6}>
          <StatCard tone="amber" icon={<FallOutlined />} label="Tháng thấp nhất" value={points(worst?.total)} loading={loading} footer={worst ? periodName(worst.period) : "chưa có"} />
        </Col>
        <Col span={24}>
          <Panel title="Tổng điểm từng tháng" extra={<span className="muted">Cột đậm là tháng đã chốt, cột nhạt là điểm tạm tính</span>}>
            {loading ? (
              <Skeleton active paragraph={{ rows: 6 }} />
            ) : (
              <ScoreChart
                config={config}
                bars={(rows ?? []).map((row) => ({
                  key: row.period.id,
                  label: `T${row.period.number}`,
                  total: row.total,
                  final: row.period.status === "closed",
                }))}
              />
            )}
          </Panel>
        </Col>
        <Col span={24}>
          <Panel title="Bảng điểm" extra={<span className="muted">Cột a, b, c theo Bảng 1 đến 3 của sổ tay</span>} flush>
            <Table
              rowKey={(row) => row.period.id}
              loading={loading}
              dataSource={rows}
              columns={columns}
              pagination={false}
              locale={emptyText("Chưa có điểm của kỳ nào trong năm")}
              scroll={{ x: 1100 }}
            />
          </Panel>
        </Col>
        <Col span={24}>
          <Panel
            title="Bảng điểm từng công việc"
            extra={<PeriodSelect value={sheetPeriod} onChange={(id) => setPeriodParam(String(id))} />}
            flush
          >
            {sheet.error ? (
              <LoadError message={sheet.error} onRetry={sheet.reload} />
            ) : (
              <ScoreSheet rows={sheet.data ?? []} loading={sheet.loading} summary open={(id) => go(`tasks/${id}`)} />
            )}
          </Panel>
        </Col>
      </Row>
    </>
  );
}
