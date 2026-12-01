// SPDX-License-Identifier: Apache-2.0
import { DownloadOutlined, FileOutlined } from "@ant-design/icons";
import { App, Button, Empty, Skeleton } from "antd";
import { useLoad } from "../hooks/useLoad";
import { download, fileInfo, size } from "../services/files";

export function FileList({ ids }: { ids: string[] }) {
  const { message } = App.useApp();
  const files = useLoad(() => Promise.all(ids.map(async (id) => ({ id, info: await fileInfo(id) }))), [ids.join(",")]);
  if (!ids.length) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Lần nộp này không kèm file" />;
  }
  if (files.loading) {
    return <Skeleton active paragraph={{ rows: 2 }} />;
  }
  return (
    <ul className="file-list">
      {(files.data ?? []).map(({ id, info }) => (
        <li key={id}>
          <FileOutlined />
          <div className="file-main">
            <div className="file-name">{info?.name ?? "File không mở được"}</div>
            <div className="muted">{info ? size(info.size) : "Công chức chưa chia sẻ file này cho bạn"}</div>
          </div>
          {info && (
            <Button
              icon={<DownloadOutlined />}
              onClick={() => download(id).catch((error: Error) => message.error(error.message))}
              aria-label={`Tải ${info.name}`}
            >
              Tải về
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
