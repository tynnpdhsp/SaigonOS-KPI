// SPDX-License-Identifier: Apache-2.0
import { ReloadOutlined } from "@ant-design/icons";
import { Button, Result } from "antd";

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Result
      status="warning"
      title="Không tải được dữ liệu"
      subTitle={message}
      extra={
        <Button icon={<ReloadOutlined />} onClick={onRetry}>
          Thử lại
        </Button>
      }
    />
  );
}
