// SPDX-License-Identifier: Apache-2.0
import { Button, Col, Row, Skeleton, Table } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useDirectory } from "../app/directory";
import type { PageProps } from "../app/routes";
import { FactStrip } from "../components/FactStrip";
import { LoadError } from "../components/LoadError";
import { PageHead } from "../components/PageHead";
import { Panel } from "../components/Panel";
import { PersonCell } from "../components/PersonCell";
import { StatCard } from "../components/StatCard";
import { resultColumns } from "../components/tableColumns";
import { emptyText } from "../components/tablePresets";
import { byUrgency, TaskList } from "../components/TaskList";
import { useLiveVersion } from "../hooks/useLiveVersion";
import { useLoad } from "../hooks/useLoad";
import { Strip } from "../components/Strip";
import { countByStatus, ended, formStateOf, pendingPeriod, periodName } from "../model/status";
import { ASSIGNMENT_FIELDS, type Assignment, type MonthlyForm, type Score } from "../model/types";
import { get } from "../services/api";
import { daysBetween, number, percent, points, today } from "../utils/format";

const LIST_SIZE = 6;

export function Overview({ go }: PageProps) {
  const { me, current, heads, officials, config, unit, periods, evaluates } = useDirectory();
  const version = useLiveVersion();
  const day = today();
  const pending = pendingPeriod(periods, current);
  const due = pending && pending.status === "open" && ended(pending, day) ? pending : undefined;
  const ids = evaluates.map((person) => person.id).join(",");
  const forms = useLoad(async () => {
    if (!due) {
      return undefined;
    }
    const [own, waiting] = await Promise.all([
      get<MonthlyForm[]>(`monthly_forms?period_id=eq.${due.id}&official_id=eq.${me.id}`),
      ids
        ? get<MonthlyForm[]>(`monthly_forms?period_id=eq.${due.id}&official_id=in.(${ids})&submitted_at=not.is.null&confirmed_at=is.null`)
        : Promise.resolve([]),
    ]);
    return { own: own[0], waiting: waiting.length };
  }, [due?.id, ids, version]);
  const month = useLoad(async () => {
    if (!current) {
      return { tasks: [], scores: [] };
    }
    const [tasks, scores] = await Promise.all([
      get<Assignment[]>(`assignments?select=${ASSIGNMENT_FIELDS}&period_id=eq.${current.id}&order=due_on,id`),
      get<Score[]>(`rpc/period_scores?period=${current.id}`),
    ]);
    return { tasks, scores };
  }, [current?.id, version]);

  if (!current) {
    return <PageHead title="Tổng quan" text="Chưa có kỳ đánh giá nào chứa ngày hôm nay." />;
  }
  if (month.error) {
    return <LoadError message={month.error} onRetry={month.reload} />;
  }

  const loading = month.loading && !month.data;
  const tasks = month.data?.tasks ?? [];
  const scores = month.data?.scores ?? [];
  const mine = tasks.filter((task) => task.official_id === me.id && !task.transferred);
  const own = countByStatus(mine, day);
  const score = scores.find((row) => row.official_id === me.id);
  const team = scores.filter((row) => row.official_id !== me.id);
  const teamTasks = tasks.filter((task) => task.official_id !== me.id && !task.transferred);
  const teamCount = countByStatus(teamTasks, day);
  const results = team.map((row) => row.result_points).filter((value): value is number => value !== null);
  const average = results.length ? results.reduce((sum, value) => sum + value, 0) / results.length : null;
  const left = daysBetween(day, current.due_to);
  const approvedShare = mine.length ? Math.round((own.approved / mine.length) * 100) : 0;
  const people: ColumnsType<Score> = [
    {
      title: "Công chức",
      key: "name",
      width: 260,
      fixed: "left",
      render: (_, row) => <PersonCell official={officials.get(row.official_id)} />,
      sorter: (a, b) =>
        (officials.get(a.official_id)?.full_name ?? "").localeCompare(officials.get(b.official_id)?.full_name ?? "", "vi"),
    },
  ];

  return (
    <>
      <PageHead
        title="Tổng quan"
        text={left > 0 ? `${periodName(current)} còn ${left} ngày nữa là hết kỳ.` : `Hôm nay là ngày cuối của ${periodName(current).toLowerCase()}.`}
      />
      {due && forms.data && (formStateOf(forms.data.own) === "none" || formStateOf(forms.data.own) === "draft") && (
        <Strip tone="warn">
          {periodName(due)} đã kết thúc, bạn chưa gửi phiếu theo dõi, đánh giá. <a onClick={() => go(`my-forms?period=${due.id}`)}>Mở phiếu</a>
        </Strip>
      )}
      {due && (forms.data?.waiting ?? 0) > 0 && (
        <Strip>
          Có {forms.data!.waiting} phiếu {periodName(due).toLowerCase()} chờ bạn xác nhận.{" "}
          <a onClick={() => go(`team-forms?period=${due.id}`)}>Xem phiếu</a>
        </Strip>
      )}
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            label={`Công việc trong ${current.kind === "month" ? "tháng" : "quý"}`}
            value={mine.length}
            loading={loading}
            footer={`${mine.filter((task) => task.kind === "planned").length} được giao, ${mine.filter((task) => task.kind !== "planned").length} thêm`}
            onOpen={() => go("my-tasks")}
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            label="Đã duyệt"
            value={own.approved}
            loading={loading}
            footer={`${approvedShare}% số công việc trong ${current.kind === "month" ? "tháng" : "quý"}`}
            onOpen={() => go("my-tasks?status=approved")}
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            label="Chờ duyệt"
            value={own.waiting}
            loading={loading}
            footer={`${own.rework} công việc phải làm lại`}
            onOpen={() => go("my-tasks?status=waiting")}
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            label="Quá hạn"
            value={own.overdue}
            loading={loading}
            footer="đã qua hạn, chưa báo xong"
            onOpen={() => go("my-tasks?status=overdue")}
          />
        </Col>
        <Col span={24}>
          <Panel
            title="Điểm tạm tính của tôi"
            extra={score?.result_points === null && !loading ? <span className="muted">Chưa đủ dữ liệu để tính điểm kết quả</span> : undefined}
          >
            {loading ? (
              <Skeleton active title={false} paragraph={{ rows: 2 }} />
            ) : (
              <FactStrip
                columns={6}
                short
                items={[
                  { label: "Số lượng (a)", value: <span className="fact-number">{percent(score?.a)}</span> },
                  { label: "Chất lượng (b)", value: <span className="fact-number">{percent(score?.b)}</span> },
                  { label: "Tiến độ (c)", value: <span className="fact-number">{percent(score?.c)}</span> },
                  {
                    label: "Điểm kết quả",
                    value: <span className="fact-number">{score?.result_points == null ? "–" : `${points(score.result_points)} / ${config.result_max}`}</span>,
                  },
                  {
                    label: "Tiêu chí chung",
                    value: <span className="fact-number">{score?.general_points == null ? "chưa chấm" : `${points(score.general_points)} / ${config.general_max}`}</span>,
                  },
                  { label: "Tổng tạm tính", value: <span className="fact-number">{points(score?.total)}</span> },
                ]}
              />
            )}
          </Panel>
        </Col>
        <Col span={24}>
          <Panel
            title={`Công việc cần chú ý, ${periodName(current).toLowerCase()}`}
            extra={
              <Button type="link" onClick={() => go("my-tasks")}>
                Xem tất cả {mine.length} công việc
              </Button>
            }
          >
            <TaskList tasks={byUrgency(mine, day).slice(0, LIST_SIZE)} loading={loading} />
          </Panel>
        </Col>
      </Row>
      {heads && (
        <>
          <h2 className="group-title">{unit?.name ?? "Phòng"}</h2>
          <Row gutter={[16, 16]}>
            <Col xs={24} sm={12} xl={6}>
              <StatCard
                label="Công chức của phòng"
                value={team.length}
                loading={loading}
                footer={`${teamTasks.length} công việc trong ${current.kind === "month" ? "tháng" : "quý"}`}
                onOpen={() => go("team-tasks")}
              />
            </Col>
            <Col xs={24} sm={12} xl={6}>
              <StatCard
                label="Chờ trưởng phòng duyệt"
                value={teamCount.waiting}
                loading={loading}
                footer={`${teamCount.rework} công việc đang làm lại`}
                onOpen={() => go("team-tasks?status=waiting")}
              />
            </Col>
            <Col xs={24} sm={12} xl={6}>
              <StatCard
                label="Công việc quá hạn"
                value={teamCount.overdue}
                loading={loading}
                footer="đã qua hạn, chưa báo xong"
                onOpen={() => go("team-tasks?status=overdue")}
              />
            </Col>
            <Col xs={24} sm={12} xl={6}>
              <StatCard
                label="Kết quả trung bình"
                value={number(average, 2)}
                loading={loading}
                footer={`điểm kết quả tạm tính, thang ${config.result_max}`}
              />
            </Col>
            <Col span={24}>
              <Panel title="Kết quả tạm tính của phòng" flush>
                <Table
                  rowKey="official_id"
                  loading={loading}
                  dataSource={[...team].sort((a, b) => (b.result_points ?? -1) - (a.result_points ?? -1))}
                  columns={[...people, ...resultColumns<Score>(config)]}
                  pagination={false}
                  locale={emptyText("Phòng chưa có công chức nào có điểm trong kỳ này")}
                  scroll={{ x: 1470 }}
                />
              </Panel>
            </Col>
          </Row>
        </>
      )}
    </>
  );
}
