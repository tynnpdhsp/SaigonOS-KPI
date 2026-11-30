// SPDX-License-Identifier: Apache-2.0
import { Empty } from "antd";
import type { TablePaginationConfig } from "antd";

export function pagination(unit: string): TablePaginationConfig {
  return {
    defaultPageSize: 10,
    pageSizeOptions: [10, 20, 50],
    showSizeChanger: true,
    hideOnSinglePage: true,
    showTotal: (total, [from, to]) => `${from}–${to} trên ${total} ${unit}`,
  };
}

export function emptyText(text: string) {
  return { emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={text} /> };
}
