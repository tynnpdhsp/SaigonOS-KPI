// SPDX-License-Identifier: Apache-2.0
import { App, Button, Col, Descriptions, Result, Row, Skeleton, Tag } from "antd";
import { type ReactNode, useState } from "react";
import { useDirectory } from "../app/directory";
import { nameOf } from "../app/people";
import { idOf, type PageProps } from "../app/routes";
import { HandlePanel } from "../components/actions/HandlePanel";
import { ReportPanel } from "../components/actions/ReportPanel";
import { ReviewPanel } from "../components/actions/ReviewPanel";
import { FileList } from "../components/FileList";
import { LoadError } from "../components/LoadError";
import { PageHead } from "../components/PageHead";
import { Panel } from "../components/Panel";
import { ScoreFacts } from "../components/ScoreFacts";
import { Strip } from "../components/Strip";
import { TaskHistory } from "../components/TaskHistory";
import { WorkLogPanel } from "../components/WorkLogPanel";
import { useLiveVersion } from "../hooks/useLiveVersion";
import { useLoad } from "../hooks/useLoad";
import { BASIS, KIND, periodName, STATUS, statusOf } from "../model/status";
import {
  ASSIGNMENT_FIELDS,
  type Assignment,
  type Official,
  type TaskScore,
  type WorkAction,
  type WorkLog,
} from "../model/types";
import { get } from "../services/api";
import { startFlow } from "../services/workflow";
import { date, dueNote, number, today } from "../utils/format";

function situation(task: Assignment, officials: Map<number, Official>, day: string): ReactNode {
  const reviewer = nameOf(officials, task.reviewer_id);
  switch (statusOf(task, day)) {
    case "draft":
      return <Strip tone="warn">Công việc đã lưu nhưng chưa gửi cho người thực hiện.</Strip>;
    case "waiting":
      return <Strip>Đang chờ {reviewer} duyệt sản phẩm.</Strip>;
    case "unable":
      return <Strip tone="warn">Người thực hiện báo không làm được. Đang chờ {reviewer} xử lý.</Strip>;
    case "approved":
      return <Strip tone="ok">Sản phẩm đã được duyệt ngày {date(task.approved_at)}.</Strip>;
    case "transferred":
      return <Strip>Công việc đã chuyển cho người khác thực hiện.</Strip>;
    case "rework":
      return <Strip tone="warn">Người thực hiện đang làm lại theo yêu cầu của {reviewer}.</Strip>;
    case "overdue":
      return <Strip tone="error">Công việc đã quá hạn, người thực hiện chưa nộp sản phẩm.</Strip>;
    default:
      return <Strip>Người thực hiện đang làm công việc này.</Strip>;
  }
}

export function TaskDetail({ go, path }: PageProps) {
  const id = idOf(path);
  const { me, officials, periods } = useDirectory();
  const { message } = App.useApp();
  const version = useLiveVersion();
  const [sending, setSending] = useState(false);
  const day = today();
  const loaded = useLoad(async () => {
    const [task] = await get<Assignment[]>(`assignments?select=${ASSIGNMENT_FIELDS}&id=eq.${id}`);
    if (!task) {
      return null;
    }
    const [actions, scores, logs] = await Promise.all([
      get<WorkAction[]>(`work_actions?assignment_id=eq.${id}&committed_at=not.is.null&order=committed_at,id`),
      get<TaskScore[]>(`assignment_scores?id=eq.${id}`),
      get<WorkLog[]>(`work_logs?assignment_id=eq.${id}&order=logged_on.desc,id.desc`),
    ]);
    return { task, actions, score: scores[0], logs };
  }, [id, version]);

  if (loaded.error) {
    return <LoadError message={loaded.error} onRetry={loaded.reload} />;
  }
  if (loaded.data === undefined) {
    return <Skeleton active paragraph={{ rows: 8 }} />;
  }
  if (loaded.data === null) {
    return (
      <Result
        status="404"
        title={`Không có công việc số ${id}`}
        subTitle="Công việc không có hoặc nằm ngoài phạm vi bạn được xem."
        extra={<Button onClick={() => go("my-tasks")}>Về danh sách công việc của tôi</Button>}
      />
    );
  }

  const { task, actions, score, logs } = loaded.data;
  const status = STATUS[statusOf(task, day)];
  const period = periods.find((item) => item.id === task.period_id);
  const mine = task.official_id === me.id;
  const reviewing = task.reviewer_id === me.id;
  const last = (kind: WorkAction["kind"]) => [...actions].reverse().find((action) => action.kind === kind);
  const report = last("report");
  const reviewer = task.reviewer_id ? (officials.get(task.reviewer_id)?.user_id ?? null) : null;
  const note = ["open"].includes(task.stage) ? dueNote(task.due_on, day) : undefined;

  async function resend() {
    setSending(true);
    try {
      await startFlow({ assignment_id: task.id });
      message.success(`Đã gửi công việc số ${task.id} cho người thực hiện.`);
      setTimeout(loaded.reload, 1500);
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setSending(false);
    }
  }

  let title = "Tình trạng";
  let action: ReactNode = situation(task, officials, day);
  if (mine && task.stage === "open") {
    title = task.rework_count > 0 ? "Nộp lại sản phẩm" : "Báo cáo kết quả";
    action = (
      <>
        {task.rework_count > 0 && (
          <Strip tone="warn">Người duyệt yêu cầu làm lại. Xem lý do trong lịch sử xử lý.</Strip>
        )}
        <ReportPanel task={task} reviewer={reviewer} onDone={loaded.reload} />
      </>
    );
  } else if (reviewing && task.stage === "submitted") {
    title = "Duyệt sản phẩm";
    action = <ReviewPanel task={task} report={report} onDone={loaded.reload} />;
  } else if (reviewing && task.stage === "unable") {
    title = "Xử lý công việc không làm được";
    action = <HandlePanel task={task} unable={last("unable")} onDone={loaded.reload} />;
  } else if (task.stage === "draft" && task.assigned_by === me.id) {
    title = "Chưa gửi";
    action = (
      <>
        {situation(task, officials, day)}
        <Button type="primary" loading={sending} onClick={() => void resend()}>
          Gửi lại
        </Button>
      </>
    );
  }

  return (
    <>
      <PageHead title={`Công việc số ${task.id}`} text={task.title}>
        <Tag color={status.color} className="head-tag">
          {status.label}
        </Tag>
        <Button onClick={() => go(mine ? "my-tasks" : "team-tasks")}>Quay lại danh sách</Button>
      </PageHead>
      <Row gutter={[16, 16]}>
        <Col xs={24} xl={15}>
          <div className="stack">
            <Panel title="Thông tin công việc">
              <Descriptions column={{ xs: 1, sm: 1, md: 1, lg: 1, xl: 1, xxl: 2 }} size="middle" className="task-facts">
                <Descriptions.Item label="Người thực hiện">{nameOf(officials, task.official_id)}</Descriptions.Item>
                <Descriptions.Item label="Kỳ đánh giá">{period ? periodName(period) : "–"}</Descriptions.Item>
                <Descriptions.Item label="Người giao">{nameOf(officials, task.assigned_by)}</Descriptions.Item>
                <Descriptions.Item label="Người duyệt">{nameOf(officials, task.reviewer_id)}</Descriptions.Item>
                <Descriptions.Item label="Loại công việc">
                  {KIND[task.kind]}
                  {task.transferred_from && (
                    <>
                      {", nhận lại từ "}
                      <a onClick={() => go(`tasks/${task.transferred_from}`)}>công việc số {task.transferred_from}</a>
                    </>
                  )}
                </Descriptions.Item>
                <Descriptions.Item label="Căn cứ giao">
                  {BASIS[task.basis]}
                  {task.hours !== null && `, ${number(task.hours, 1)} giờ`}
                </Descriptions.Item>
                <Descriptions.Item label="Sản phẩm đầu ra">{task.output}</Descriptions.Item>
                <Descriptions.Item label="Số lượng giao">{number(task.quantity, 2)}</Descriptions.Item>
                <Descriptions.Item label="Hệ số quy đổi">
                  {number(task.coefficient, 2)}
                  {task.share < 1 && `, tỷ trọng ${number(task.share * 100, 1)}%`}
                </Descriptions.Item>
                <Descriptions.Item label="Hạn hoàn thành">
                  {date(task.due_on)}
                  {note && <span className={note.late ? "late inline" : "left inline"}>{note.text}</span>}
                </Descriptions.Item>
                <Descriptions.Item label="Nộp file sản phẩm">
                  {task.needs_file ? "Bắt buộc" : "Không bắt buộc"}
                </Descriptions.Item>
                <Descriptions.Item label="Số lần làm lại">{task.rework_count}</Descriptions.Item>
                {task.outside_reason && (
                  <Descriptions.Item label="Lý do giao ngoài danh mục" span="filled">
                    {task.outside_reason}
                  </Descriptions.Item>
                )}
                {task.delay_excuse && (
                  <Descriptions.Item label="Chậm do nguyên nhân khách quan" span="filled">
                    {task.delay_excuse}
                  </Descriptions.Item>
                )}
                {task.quality_excuse && (
                  <Descriptions.Item label="Làm lại do nguyên nhân khách quan" span="filled">
                    {task.quality_excuse}
                  </Descriptions.Item>
                )}
              </Descriptions>
            </Panel>
            <Panel
              title="Điểm của công việc"
              extra={<span className="muted">Các cột như Bảng 1 đến 3 của sổ tay</span>}
            >
              <ScoreFacts score={score} />
            </Panel>
            <Panel title="Lịch sử xử lý">
              <TaskHistory task={task} actions={actions} officials={officials} />
            </Panel>
          </div>
        </Col>
        <Col xs={24} xl={9}>
          <div className="stack">
            <Panel title={title}>{action}</Panel>
            {report && report.files.length > 0 && !(reviewing && task.stage === "submitted") && (
              <Panel title="File của lần nộp gần nhất">
                <FileList ids={report.files} />
              </Panel>
            )}
            <WorkLogPanel
              task={task}
              logs={logs}
              writable={mine && task.stage === "open" && period?.status === "open"}
              onChange={loaded.reload}
            />
          </div>
        </Col>
      </Row>
    </>
  );
}
