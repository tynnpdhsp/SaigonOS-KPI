// SPDX-License-Identifier: Apache-2.0
import { FallOutlined, LineChartOutlined, RiseOutlined } from "@ant-design/icons";
import { Col, Row, Skeleton, Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useDirectory } from "../app/directory";
import type { PageProps } from "../app/routes";
import { FactStrip } from "../components/FactStrip";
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
import { periodName, yearLevel } from "../model/status";
import type { Period, ResultRevision, Score, SummaryRow, TaskScore } from "../model/types";
import { get } from "../services/api";
import { points } from "../utils/format";

type Row = Score & { period: Period; appeal?: number };

const PARTS = [
  { key: "q1", part: "quarter", number: 1, label: "Quý I" },
  { key: "q2", part: "quarter", number: 2, label: "Quý II" },
  { key: "q3", part: "quarter", number: 3, label: "Quý III" },
  { key: "q4", part: "quarter", number: 4, label: "Quý IV" },
  { key: "h1", part: "half", number: 1, label: "6 tháng đầu năm" },
  { key: "h2", part: "half", number: 2, label: "6 tháng cuối năm" },
  { key: "y", part: "year", number: 1, label: "Cả năm" },
] as const;

const SPAN: Record<Period["kind"], Record<(typeof PARTS)[number]["part"], number>> = {
  month: { quarter: 3, half: 6, year: 12 },
  quarter: { quarter: 1, half: 2, year: 4 },
};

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
    const [closed, revisions] = await Promise.all([
      get<Score[]>(`current_results?official_id=eq.${me.id}`),
      get<Pick<ResultRevision, "period_id" | "version" | "appeal_id">[]>(
        `result_revisions?official_id=eq.${me.id}&select=period_id,version,appeal_id&order=version`,
      ),
    ]);
    const appeals = new Map(revisions.map((revision) => [revision.period_id, revision.appeal_id]));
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
      return row ? [{ ...row, period, appeal: appeals.get(period.id) }] : [];
    });
  }, [version]);

  const summary = useLoad(
    () => (year ? get<SummaryRow[]>(`rpc/results_summary?year=${year}`) : Promise.resolve([])),
    [year, version],
  );

  if (loaded.error) {
    return <LoadError message={loaded.error} onRetry={loaded.reload} />;
  }

  const rows = loaded.data;
  const loading = loaded.loading && !rows;
  const final = (rows ?? []).filter((row) => row.period.status === "closed" && row.total !== null);
  const average = final.length ? final.reduce((sum, row) => sum + (row.total ?? 0), 0) / final.length : null;
  const best = final.reduce<Row | undefined>((top, row) => (!top || (row.total ?? 0) > (top.total ?? 0) ? row : top), undefined);
  const worst = final.reduce<Row | undefined>((low, row) => (!low || (row.total ?? 0) < (low.total ?? 0) ? row : low), undefined);
  const kind = shown[0]?.kind ?? "month";
  const level = average === null ? undefined : yearLevel({ average, months: final.length }, kind, config);
  const columns: ColumnsType<Row> = [
    {
      title: "Kỳ",
      key: "period",
      width: 190,
      fixed: "left",
      render: (_, row) =>
        row.appeal ? (
          <div className="cell-stack left-stack">
            <strong className="nowrap">{periodName(row.period)}</strong>
            <a className="nowrap" onClick={() => go(`appeals/${row.appeal}`)}>
              Bản {row.version} theo kiến nghị
            </a>
          </div>
        ) : (
          <strong className="nowrap">{periodName(row.period)}</strong>
        ),
    },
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
        <Col xs={24} xl={8}>
          <StatCard
            tone="primary"
            icon={<LineChartOutlined />}
            label="Trung bình các kỳ đã chốt"
            value={
              <>
                {points(average)}
                {level && (
                  <span className="value-tag">
                    <Tag color={level.color}>{level.label}</Tag>
                  </span>
                )}
              </>
            }
            loading={loading}
            footer={`${final.length} kỳ đã chốt`}
          />
        </Col>
        <Col xs={12} xl={8}>
          <StatCard tone="blue" icon={<RiseOutlined />} label="Tháng cao nhất" value={points(best?.total)} loading={loading} footer={best ? periodName(best.period) : "chưa có"} />
        </Col>
        <Col xs={12} xl={8}>
          <StatCard tone="amber" icon={<FallOutlined />} label="Tháng thấp nhất" value={points(worst?.total)} loading={loading} footer={worst ? periodName(worst.period) : "chưa có"} />
        </Col>
        <Col span={24}>
          <Panel title="Tổng điểm từng kỳ" extra={<span className="muted">Cột viền đứt là điểm tạm tính</span>}>
            {loading ? (
              <Skeleton active paragraph={{ rows: 6 }} />
            ) : (
              <ScoreChart
                config={config}
                bars={(rows ?? []).map((row) => ({
                  key: row.period.id,
                  label: `${row.period.kind === "month" ? "T" : "Q"}${row.period.number}`,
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
              scroll={{ x: 1500 }}
            />
          </Panel>
        </Col>
        <Col span={24}>
          <Panel title="Tổng hợp quý, 6 tháng và cả năm" extra={<span className="muted">Trung bình các kỳ đã chốt, khoản 3 Điều 17</span>}>
            {summary.loading && !summary.data ? (
              <Skeleton active paragraph={{ rows: 2 }} />
            ) : (
              <FactStrip
                columns={PARTS.length}
                items={PARTS.map((part) => {
                  const row = (summary.data ?? []).find(
                    (item) => item.official_id === me.id && item.part === part.part && item.number === part.number,
                  );
                  const level = part.part === "year" ? yearLevel(row, kind, config) : undefined;
                  return {
                    label: part.label,
                    value: (
                      <>
                        <span className="fact-line">
                          <strong className="fact-number">{points(row?.average)}</strong>
                          {level && <Tag color={level.color}>{level.label}</Tag>}
                        </span>
                        <span className="fact-sub">
                          {row?.months ?? 0}/{row?.expected ?? SPAN[kind][part.part]} kỳ
                        </span>
                      </>
                    ),
                  };
                })}
              />
            )}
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
