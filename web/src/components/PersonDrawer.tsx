// SPDX-License-Identifier: Apache-2.0
import { Button, Drawer, Table } from "antd";
import { useDirectory } from "../app/directory";
import { useLoad } from "../hooks/useLoad";
import { periodName } from "../model/status";
import { ASSIGNMENT_FIELDS, type Assignment, type Official, type Period, type TaskScore } from "../model/types";
import { get } from "../services/api";
import { today } from "../utils/format";
import { LoadError } from "./LoadError";
import { ScoreSheet } from "./ScoreSheet";
import { taskColumns } from "./tableColumns";
import { emptyText } from "./tablePresets";

interface Props {
  person: Official | undefined;
  period: Period | undefined;
  show: "scores" | "tasks";
  version: number;
  go: (path: string) => void;
  onClose: () => void;
}

export function PersonDrawer({ person, period, show, version, go, onClose }: Props) {
  const { units } = useDirectory();
  const loaded = useLoad(async () => {
    if (!person || !period) {
      return { scores: [], tasks: [] };
    }
    const filter = `official_id=eq.${person.id}&period_id=eq.${period.id}&order=due_on,id`;
    if (show === "scores") {
      return { scores: await get<TaskScore[]>(`assignment_scores?${filter}`), tasks: [] };
    }
    return { scores: [], tasks: await get<Assignment[]>(`assignments?select=${ASSIGNMENT_FIELDS}&${filter}`) };
  }, [person?.id, period?.id, show, version]);
  return (
    <Drawer
      open={person !== undefined}
      onClose={onClose}
      size={1100}
      title={person ? `${person.full_name}, ${units.get(person.unit_id)?.name ?? ""}` : ""}
      extra={
        person &&
        period && (
          <Button onClick={() => go(`forms/${period.id}/${person.id}`)}>Phiếu đánh giá {periodName(period).toLowerCase()}</Button>
        )
      }
    >
      {loaded.error ? (
        <LoadError message={loaded.error} onRetry={loaded.reload} />
      ) : show === "scores" ? (
        <ScoreSheet rows={loaded.data?.scores ?? []} loading={loaded.loading} summary open={(id) => go(`tasks/${id}`)} />
      ) : (
        <Table
          rowKey="id"
          loading={loaded.loading}
          dataSource={loaded.data?.tasks}
          columns={taskColumns({ day: today() })}
          tableLayout="fixed"
          pagination={false}
          locale={emptyText("Không có công việc nào trong kỳ")}
          scroll={{ x: 1000 }}
          rowClassName={() => "clickable"}
          onRow={(task) => ({ onClick: () => go(`tasks/${task.id}`) })}
        />
      )}
    </Drawer>
  );
}
