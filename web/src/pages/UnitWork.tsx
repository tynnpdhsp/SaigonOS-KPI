// SPDX-License-Identifier: Apache-2.0
import { PlusOutlined } from "@ant-design/icons";
import { App, Button, Select, Table } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useState } from "react";
import { useDirectory } from "../app/directory";
import { teamLabel } from "../app/people";
import type { PageProps } from "../app/routes";
import { AssignForm } from "../components/forms/AssignForm";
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
import { ASSIGNMENT_FIELDS, type Assignment, type Official, type WorkRequest } from "../model/types";
import { get } from "../services/api";
import { startFlow } from "../services/workflow";
import { today } from "../utils/format";

export function UnitWork({ go }: PageProps) {
  const directory = useDirectory();
  const { me, current, periods, officials, unit, evaluates } = directory;
  const ids = evaluates.map((person) => person.id).join(",");
  const { message } = App.useApp();
  const version = useLiveVersion();
  const day = today();
  const [assigning, setAssigning] = useState(false);
  const [sending, setSending] = useState<number>();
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
            `assignments?select=${ASSIGNMENT_FIELDS}&period_id=eq.${periodId}&official_id=in.(${ids})&order=official_id,due_on,id`,
          )
        : Promise.resolve([]),
    [periodId, ids, version],
  );
  const requests = useLoad(
    () =>
      get<WorkRequest[]>(
        `work_requests?reviewer_id=eq.${me.id}&status=eq.pending&opened_at=not.is.null&order=created_at`,
      ),
    [version],
  );
  const all = tasks.data ?? [];
  const people = [...new Set(all.map((task) => task.official_id))]
    .map((id) => officials.get(id))
    .filter((official): official is Official => official !== undefined)
    .sort((a, b) => a.full_name.localeCompare(b.full_name, "vi"));
  const forPerson = all.filter((task) => person === undefined || task.official_id === person);
  const shown = forPerson.filter((task) => status === "all" || statusOf(task, day) === status);
  const waiting = (task: Assignment) =>
    task.reviewer_id === me.id && (task.stage === "submitted" || task.stage === "unable");

  async function resend(task: Assignment) {
    setSending(task.id);
    try {
      await startFlow({ assignment_id: task.id });
      message.success(`Đã gửi công việc số ${task.id} cho người thực hiện.`);
      setTimeout(tasks.reload, 1500);
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setSending(undefined);
    }
  }

  const columns: ColumnsType<Assignment> = [
    ...taskColumns({ day, officials }),
    {
      title: "Thao tác",
      key: "action",
      width: 130,
      align: "center",
      render: (_, task) => {
        if (task.stage === "draft" && task.assigned_by === me.id) {
          return (
            <Button
              size="small"
              loading={sending === task.id}
              onClick={(event) => {
                event.stopPropagation();
                void resend(task);
              }}
            >
              Gửi lại
            </Button>
          );
        }
        if (waiting(task)) {
          return (
            <Button size="small" type="primary" onClick={() => go(`tasks/${task.id}`)}>
              {task.stage === "submitted" ? "Duyệt" : "Xử lý"}
            </Button>
          );
        }
        return null;
      },
    },
  ];

  return (
    <>
      <PageHead
        title={teamLabel(directory)}
        text={
          teamLabel(directory) === "Công việc của phòng"
            ? `Công việc của công chức thuộc ${unit?.name ?? "phòng"}, theo từng kỳ đánh giá.`
            : "Công việc của những người bạn đánh giá theo Điều 10 Nghị định 335/2025/NĐ-CP."
        }
      >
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
        {period?.status === "open" && (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setAssigning(true)}>
            Giao công việc
          </Button>
        )}
      </PageHead>
      <div className="stack">
        {(requests.data?.length ?? 0) > 0 && (
          <Panel title={`Đề xuất công việc phát sinh chờ duyệt (${requests.data!.length})`} flush>
            <Table
              rowKey="id"
              dataSource={requests.data}
              columns={requestColumns(officials)}
              pagination={false}
              scroll={{ x: 1000 }}
              onRow={(request) => ({ onClick: () => go(`requests/${request.id}`), className: "clickable" })}
            />
          </Panel>
        )}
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
              columns={columns}
              pagination={pagination("công việc")}
              locale={emptyText(
                status === "all" ? "Không có công việc nào trong kỳ này" : "Không có công việc ở trạng thái này",
              )}
              scroll={{ x: 1380 }}
              rowClassName={(task) => (waiting(task) ? "clickable needs-me" : "clickable")}
              onRow={(task) => ({ onClick: () => go(`tasks/${task.id}`) })}
            />
          )}
        </Panel>
      </div>
      {period && (
        <AssignForm
          open={assigning}
          period={period}
          onClose={() => setAssigning(false)}
          onDone={() => {
            setAssigning(false);
            tasks.reload();
          }}
        />
      )}
    </>
  );
}
