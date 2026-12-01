// SPDX-License-Identifier: Apache-2.0
import { PlusOutlined } from "@ant-design/icons";
import { Button, Table } from "antd";
import { useState } from "react";
import { useDirectory } from "../app/directory";
import type { PageProps } from "../app/routes";
import { RequestForm } from "../components/forms/RequestForm";
import { LoadError } from "../components/LoadError";
import { PageHead } from "../components/PageHead";
import { Panel } from "../components/Panel";
import { PeriodSelect } from "../components/PeriodSelect";
import { requestColumns } from "../components/requestColumns";
import { statusChoice, StatusFilter } from "../components/StatusFilter";
import { taskColumns } from "../components/tableColumns";
import { emptyText, pagination } from "../components/tablePresets";
import { useLiveVersion } from "../hooks/useLiveVersion";
import { useLoad } from "../hooks/useLoad";
import { useQueryParam } from "../hooks/useQueryParam";
import { countByStatus, periodName, statusOf } from "../model/status";
import { ASSIGNMENT_FIELDS, type Assignment, type WorkRequest } from "../model/types";
import { get } from "../services/api";
import { today } from "../utils/format";

export function MyWork({ go }: PageProps) {
  const { me, current, periods } = useDirectory();
  const version = useLiveVersion();
  const day = today();
  const [asking, setAsking] = useState(false);
  const [periodParam, setPeriodParam] = useQueryParam("period");
  const [statusParam, setStatusParam] = useQueryParam("status");
  const periodId = periods.some((item) => item.id === Number(periodParam)) ? Number(periodParam) : current?.id;
  const status = statusChoice(statusParam);
  const period = periods.find((item) => item.id === periodId);
  const tasks = useLoad(
    () =>
      periodId
        ? get<Assignment[]>(
            `assignments?select=${ASSIGNMENT_FIELDS}&period_id=eq.${periodId}&official_id=eq.${me.id}&order=due_on,id`,
          )
        : Promise.resolve([]),
    [periodId, version],
  );
  const requests = useLoad(
    () =>
      periodId
        ? get<WorkRequest[]>(`work_requests?period_id=eq.${periodId}&official_id=eq.${me.id}&order=created_at.desc`)
        : Promise.resolve([]),
    [periodId, version],
  );
  const all = tasks.data ?? [];
  const shown = all.filter((task) => status === "all" || statusOf(task, day) === status);

  return (
    <>
      <PageHead
        title="Công việc của tôi"
        text="Công việc được giao, nhận thêm và đột xuất của từng kỳ đánh giá. Bấm vào một dòng để báo cáo kết quả."
      >
        <PeriodSelect value={periodId} onChange={(id) => setPeriodParam(String(id))} />
        {period?.status === "open" && (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setAsking(true)}>
            Đăng ký công việc phát sinh
          </Button>
        )}
      </PageHead>
      <div className="stack">
        <Panel
          title={period ? periodName(period) : "Chưa chọn kỳ"}
          extra={
            <StatusFilter
              counts={countByStatus(all, day)}
              value={status}
              onChange={(choice) => setStatusParam(choice === "all" ? null : choice)}
            />
          }
          flush
        >
          {tasks.error ? (
            <LoadError message={tasks.error} onRetry={tasks.reload} />
          ) : (
            <Table
              rowKey="id"
              loading={tasks.loading}
              dataSource={shown}
              columns={taskColumns({ day })}
              pagination={pagination("công việc")}
              locale={emptyText(
                status === "all" ? "Không có công việc nào trong kỳ này" : "Không có công việc ở trạng thái này",
              )}
              scroll={{ x: 1000 }}
              onRow={(task) => ({ onClick: () => go(`tasks/${task.id}`), className: "clickable" })}
            />
          )}
        </Panel>
        <Panel title="Đề xuất công việc phát sinh" flush>
          {requests.error ? (
            <LoadError message={requests.error} onRetry={requests.reload} />
          ) : (
            <Table
              rowKey="id"
              loading={requests.loading}
              dataSource={requests.data ?? []}
              columns={requestColumns()}
              pagination={pagination("đề xuất")}
              locale={emptyText("Chưa có đề xuất nào trong kỳ này")}
              scroll={{ x: 900 }}
              onRow={(request) => ({ onClick: () => go(`requests/${request.id}`), className: "clickable" })}
            />
          )}
        </Panel>
      </div>
      {period && (
        <RequestForm
          open={asking}
          period={period}
          onClose={() => setAsking(false)}
          onDone={() => {
            setAsking(false);
            requests.reload();
          }}
        />
      )}
    </>
  );
}
