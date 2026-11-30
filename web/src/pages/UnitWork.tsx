// SPDX-License-Identifier: Apache-2.0
import { Select, Table } from "antd";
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
import { ASSIGNMENT_FIELDS, type Assignment, type Official } from "../model/types";
import { get } from "../services/api";
import { today } from "../utils/format";

export function UnitWork() {
  const { me, current, periods, officials, unit } = useDirectory();
  const version = useLiveVersion();
  const day = today();
  const [periodParam, setPeriodParam] = useQueryParam("period");
  const [statusParam, setStatusParam] = useQueryParam("status");
  const [personParam, setPersonParam] = useQueryParam("person");
  const periodId = periods.some((item) => item.id === Number(periodParam)) ? Number(periodParam) : current?.id;
  const status = statusChoice(statusParam);
  const person = officials.has(Number(personParam)) ? Number(personParam) : undefined;
  const period = periods.find((item) => item.id === periodId);
  const tasks = useLoad(
    () =>
      periodId
        ? get<Assignment[]>(
            `assignments?select=${ASSIGNMENT_FIELDS}&period_id=eq.${periodId}&official_id=neq.${me.id}&order=official_id,due_on,id`,
          )
        : Promise.resolve([]),
    [periodId, version],
  );
  const all = tasks.data ?? [];
  const people = [...new Set(all.map((task) => task.official_id))]
    .map((id) => officials.get(id))
    .filter((official): official is Official => official !== undefined)
    .sort((a, b) => a.full_name.localeCompare(b.full_name, "vi"));
  const forPerson = all.filter((task) => person === undefined || task.official_id === person);
  const shown = forPerson.filter((task) => status === "all" || statusOf(task, day) === status);

  return (
    <>
      <PageHead title="Việc của phòng" text={`Việc của công chức thuộc ${unit?.name ?? "phòng"}, theo từng kỳ đánh giá.`}>
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          placeholder="Mọi công chức"
          value={person}
          onChange={(id?: number) => setPersonParam(id === undefined ? null : String(id))}
          options={people.map((official) => ({ value: official.id, label: official.full_name }))}
          style={{ width: 240 }}
          aria-label="Công chức"
        />
        <PeriodSelect value={periodId} onChange={(id) => setPeriodParam(String(id))} />
      </PageHead>
      <Panel
        title={period ? periodName(period) : "Chưa chọn kỳ"}
        extra={
          <StatusFilter
            counts={countByStatus(forPerson, day)}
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
            columns={taskColumns({ day, officials })}
            pagination={pagination("việc")}
            locale={emptyText(status === "all" ? "Không có việc nào trong kỳ này" : "Không có việc ở trạng thái này")}
            scroll={{ x: 1250 }}
          />
        )}
      </Panel>
    </>
  );
}
