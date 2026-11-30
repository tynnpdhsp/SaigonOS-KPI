// SPDX-License-Identifier: Apache-2.0
import { Table } from "antd";
import { useDirectory } from "../app/directory";
import { LoadError } from "../components/LoadError";
import { PageHead } from "../components/PageHead";
import { Panel } from "../components/Panel";
import { PeriodSelect } from "../components/PeriodSelect";
import { statusChoice, StatusFilter } from "../components/StatusFilter";
import { taskColumns } from "../components/tableColumns";
import { emptyText, pagination } from "../components/tablePresets";
import { useLiveVersion } from "../hooks/useLiveVersion";
import { useLoad } from "../hooks/useLoad";
import { useQueryParam } from "../hooks/useQueryParam";
import { countByStatus, periodName, statusOf } from "../model/status";
import { ASSIGNMENT_FIELDS, type Assignment } from "../model/types";
import { get } from "../services/api";
import { today } from "../utils/format";

export function MyWork() {
  const { me, current, periods } = useDirectory();
  const version = useLiveVersion();
  const day = today();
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
  const all = tasks.data ?? [];
  const shown = all.filter((task) => status === "all" || statusOf(task, day) === status);

  return (
    <>
      <PageHead title="Việc của tôi" text="Việc được giao, việc nhận thêm và việc đột xuất của từng kỳ đánh giá.">
        <PeriodSelect value={periodId} onChange={(id) => setPeriodParam(String(id))} />
      </PageHead>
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
            pagination={pagination("việc")}
            locale={emptyText(status === "all" ? "Không có việc nào trong kỳ này" : "Không có việc ở trạng thái này")}
            scroll={{ x: 1000 }}
          />
        )}
      </Panel>
    </>
  );
}
