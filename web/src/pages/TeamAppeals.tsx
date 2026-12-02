// SPDX-License-Identifier: Apache-2.0
import { Segmented, Table } from "antd";
import { useDirectory } from "../app/directory";
import type { PageProps } from "../app/routes";
import { appealColumns } from "../components/appealColumns";
import { LoadError } from "../components/LoadError";
import { PageHead } from "../components/PageHead";
import { Panel } from "../components/Panel";
import { emptyText, pagination } from "../components/tablePresets";
import { useLiveVersion } from "../hooks/useLiveVersion";
import { useLoad } from "../hooks/useLoad";
import { useQueryParam } from "../hooks/useQueryParam";
import { appealStateOf } from "../model/status";
import type { AppealCase } from "../model/types";
import { get } from "../services/api";
import { today } from "../utils/format";

type Choice = "open" | "done" | "all";

export function TeamAppeals({ go }: PageProps) {
  const { me, officials, config } = useDirectory();
  const version = useLiveVersion();
  const day = today();
  const [choiceParam, setChoiceParam] = useQueryParam("show");
  const choice: Choice = choiceParam === "done" || choiceParam === "all" ? choiceParam : "open";
  const loaded = useLoad(
    () => get<AppealCase[]>(`appeal_cases?resolver_id=eq.${me.id}&opened_at=not.is.null&order=due_on,id`),
    [version],
  );
  const all = loaded.data ?? [];
  const waiting = all.filter((appeal) => appeal.status === "open");
  const done = all.filter((appeal) => appeal.status !== "open").reverse();
  const shown = choice === "open" ? waiting : choice === "done" ? done : [...waiting, ...done];
  const overdue = waiting.filter((appeal) => appealStateOf(appeal, day) === "overdue").length;

  return (
    <>
      <PageHead
        title="Giải quyết kiến nghị"
        text={`Kiến nghị của những người bạn đánh giá hoặc xếp loại. Hạn giải quyết là ${config.appeal_days} ngày làm việc kể từ ngày gửi (Điều 22).`}
      />
      <Panel
        title={`${waiting.length} kiến nghị chờ giải quyết${overdue > 0 ? `, ${overdue} quá hạn` : ""}`}
        extra={
          <div className="status-filter">
            <Segmented
              value={choice}
              onChange={(value) => setChoiceParam(value === "open" ? null : String(value))}
              options={[
                { value: "open", label: `Chờ giải quyết (${waiting.length})` },
                { value: "done", label: `Đã giải quyết (${done.length})` },
                { value: "all", label: `Tất cả (${all.length})` },
              ]}
            />
          </div>
        }
        flush
      >
        {loaded.error ? (
          <LoadError message={loaded.error} onRetry={loaded.reload} />
        ) : (
          <Table
            rowKey="id"
            tableLayout="fixed"
            loading={loaded.loading && !loaded.data}
            dataSource={shown}
            columns={appealColumns({ day, officials, show: "official" })}
            pagination={pagination("kiến nghị")}
            locale={emptyText(choice === "open" ? "Không có kiến nghị nào chờ giải quyết" : "Chưa có kiến nghị nào")}
            scroll={{ x: 1150 }}
            rowClassName={(appeal) => (appeal.status === "open" ? "clickable needs-me" : "clickable")}
            onRow={(appeal) => ({ onClick: () => go(`appeals/${appeal.id}`) })}
          />
        )}
      </Panel>
    </>
  );
}
