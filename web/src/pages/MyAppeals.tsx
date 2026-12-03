// SPDX-License-Identifier: Apache-2.0
import { PlusOutlined } from "@ant-design/icons";
import { Button, Table } from "antd";
import { useState } from "react";
import { useDirectory } from "../app/directory";
import type { PageProps } from "../app/routes";
import { appealColumns } from "../components/appealColumns";
import { AppealForm } from "../components/forms/AppealForm";
import { LoadError } from "../components/LoadError";
import { PageHead } from "../components/PageHead";
import { Panel } from "../components/Panel";
import { emptyText, pagination } from "../components/tablePresets";
import { useLiveVersion } from "../hooks/useLiveVersion";
import { useLoad } from "../hooks/useLoad";
import { useQueryParam } from "../hooks/useQueryParam";
import type { AppealCase } from "../model/types";
import { get } from "../services/api";
import { today } from "../utils/format";

export function MyAppeals({ go }: PageProps) {
  const { me, officials } = useDirectory();
  const version = useLiveVersion();
  const [subject, setSubject] = useQueryParam("subject");
  const [asking, setAsking] = useState(subject !== null);
  const loaded = useLoad(() => get<AppealCase[]>(`appeal_cases?official_id=eq.${me.id}&order=id.desc`), [version]);

  return (
    <>
      <PageHead
        title="Kiến nghị của tôi"
        text="Kiến nghị về kết quả tháng đã khóa và xếp loại chất lượng năm đã có quyết định, theo Điều 22 Nghị định 335/2025/NĐ-CP."
      >
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setAsking(true)}>
          Gửi kiến nghị
        </Button>
      </PageHead>
      <Panel title="Kiến nghị đã gửi" flush>
        {loaded.error ? (
          <LoadError message={loaded.error} onRetry={loaded.reload} />
        ) : (
          <Table
            rowKey="id"
            tableLayout="fixed"
            loading={loaded.loading && !loaded.data}
            dataSource={loaded.data ?? []}
            columns={appealColumns({ day: today(), officials, show: "resolver" })}
            pagination={pagination("kiến nghị")}
            locale={emptyText("Bạn chưa gửi kiến nghị nào")}
            scroll={{ x: 1100 }}
            onRow={(appeal) => ({ onClick: () => go(`appeals/${appeal.id}`), className: "clickable" })}
          />
        )}
      </Panel>
      <AppealForm
        open={asking}
        subject={subject ?? undefined}
        onClose={() => {
          setAsking(false);
          setSubject(null);
        }}
        onDone={(id) => go(`appeals/${id}`)}
      />
    </>
  );
}
