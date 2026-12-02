// SPDX-License-Identifier: Apache-2.0
import { Button, Segmented, Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useDirectory } from "../app/directory";
import type { PageProps } from "../app/routes";
import { LoadError } from "../components/LoadError";
import { PageHead } from "../components/PageHead";
import { Panel } from "../components/Panel";
import { PeriodSelect } from "../components/PeriodSelect";
import { PersonCell } from "../components/PersonCell";
import { Strip } from "../components/Strip";
import { levelTag } from "../components/tableColumns";
import { emptyText } from "../components/tablePresets";
import { useLiveVersion } from "../hooks/useLiveVersion";
import { useLoad } from "../hooks/useLoad";
import { useQueryParam } from "../hooks/useQueryParam";
import { ended, FORM_STATE, type FormState, formStateOf, pendingPeriod, periodName, shownLevel } from "../model/status";
import type { Assignment, GeneralScore, MonthlyForm, Official, Score, WorkRequest } from "../model/types";
import { get } from "../services/api";
import { number, points } from "../utils/format";

interface Row {
  person: Official;
  state: FormState;
  self: number | null;
  score: Score | undefined;
  waiting: number;
}

const ORDER: FormState[] = ["sent", "draft", "none", "confirmed"];

export function TeamForms({ go }: PageProps) {
  const { evaluates, periods, current, config } = useDirectory();
  const version = useLiveVersion();
  const [periodParam, setPeriodParam] = useQueryParam("period");
  const [stateParam, setStateParam] = useQueryParam("state");
  const fallback = pendingPeriod(periods, current);
  const periodId = periods.some((item) => item.id === Number(periodParam)) ? Number(periodParam) : fallback?.id;
  const period = periods.find((item) => item.id === periodId);
  const ids = evaluates.map((person) => person.id).join(",");
  const loaded = useLoad(async () => {
    if (!periodId || !ids) {
      return undefined;
    }
    const filter = `period_id=eq.${periodId}&official_id=in.(${ids})`;
    const [forms, scores, results, tasks, requests] = await Promise.all([
      get<MonthlyForm[]>(`monthly_forms?${filter}`),
      get<GeneralScore[]>(`general_scores?select=official_id,self_score&${filter}`),
      get<Score[]>(`rpc/period_scores?period=${periodId}`),
      get<Pick<Assignment, "official_id">[]>(`assignments?select=official_id&${filter}&stage=in.(draft,submitted,unable)`),
      get<Pick<WorkRequest, "official_id">[]>(`work_requests?select=official_id&${filter}&status=eq.pending`),
    ]);
    return { forms, scores, results, tasks, requests };
  }, [periodId, ids, version]);

  if (loaded.error) {
    return <LoadError message={loaded.error} onRetry={loaded.reload} />;
  }
  const data = loaded.data;
  const rows: Row[] = evaluates
    .map((person) => {
      const own = data?.scores.filter((score) => score.official_id === person.id) ?? [];
      return {
        person,
        state: formStateOf(data?.forms.find((form) => form.official_id === person.id)),
        self: own.length ? own.reduce((sum, score) => sum + score.self_score, 0) : null,
        score: data?.results.find((score) => score.official_id === person.id),
        waiting:
          (data?.tasks.filter((task) => task.official_id === person.id).length ?? 0) +
          (data?.requests.filter((request) => request.official_id === person.id).length ?? 0),
      };
    })
    .sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || a.person.full_name.localeCompare(b.person.full_name, "vi"));
  const filter = ORDER.includes(stateParam as FormState) ? (stateParam as FormState) : "all";
  const shown = rows.filter((row) => filter === "all" || row.state === filter);
  const count = (state: FormState) => rows.filter((row) => row.state === state).length;
  const confirmed = count("confirmed");

  const columns: ColumnsType<Row> = [
    { title: "Công chức", key: "person", width: 250, render: (_, row) => <PersonCell official={row.person} /> },
    {
      title: "Phiếu",
      key: "state",
      align: "center",
      width: 135,
      render: (_, row) => <Tag color={FORM_STATE[row.state].color}>{FORM_STATE[row.state].label}</Tag>,
    },
    { title: "Tự chấm (30)", key: "self", align: "center", width: 130, render: (_, row) => number(row.self, 1) },
    {
      title: "Tổng (100)",
      key: "total",
      align: "center",
      width: 120,
      render: (_, row) => <strong className="score-total">{points(row.score?.total)}</strong>,
    },
    {
      title: "Mức theo điểm",
      key: "level",
      align: "center",
      width: 190,
      render: (_, row) => levelTag(row.score && shownLevel(row.score, config)),
    },
    {
      title: "Chờ quyết định",
      key: "waiting",
      align: "center",
      width: 145,
      render: (_, row) => (row.waiting > 0 ? <Tag color="orange">{row.waiting} việc</Tag> : <span className="muted">–</span>),
    },
    {
      title: "Thao tác",
      key: "action",
      align: "center",
      width: 120,
      render: (_, row) => (
        <Button
          size="small"
          type={row.state === "sent" ? "primary" : "default"}
          onClick={(event) => {
            event.stopPropagation();
            go(`forms/${periodId}/${row.person.id}`);
          }}
        >
          {row.state === "sent" ? "Xác nhận" : "Xem phiếu"}
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHead title="Phiếu cần xác nhận" text="Phiếu của những người bạn đánh giá theo Điều 10 Nghị định 335/2025/NĐ-CP.">
        <PeriodSelect value={periodId} onChange={(id) => setPeriodParam(String(id))} />
      </PageHead>
      <div className="stack">
        {period && !ended(period) && period.status === "open" && (
          <Strip>{periodName(period)} chưa kết thúc. Phiếu được gửi từ ngày cuối của kỳ và được xác nhận sau ngày cuối của kỳ.</Strip>
        )}
        <Panel
          title={period ? `${periodName(period)}: đã xác nhận ${confirmed}/${rows.length} phiếu` : "Chưa chọn kỳ"}
          extra={
            <Segmented
              value={filter}
              onChange={(value) => setStateParam(value === "all" ? null : String(value))}
              options={[
                { value: "all", label: `Tất cả (${rows.length})` },
                ...ORDER.map((state) => ({ value: state, label: `${FORM_STATE[state].label} (${count(state)})` })),
              ]}
            />
          }
          flush
        >
          <Table
            rowKey={(row) => row.person.id}
            loading={loaded.loading && !data}
            dataSource={shown}
            columns={columns}
            pagination={false}
            locale={emptyText("Không có phiếu ở trạng thái này")}
            scroll={{ x: 1090 }}
            rowClassName={(row) => (row.state === "sent" ? "clickable needs-me" : "clickable")}
            onRow={(row) => ({ onClick: () => go(`forms/${periodId}/${row.person.id}`) })}
          />
        </Panel>
      </div>
    </>
  );
}
