// SPDX-License-Identifier: Apache-2.0
import { UserOutlined } from "@ant-design/icons";
import { Avatar } from "antd";
import type { Official } from "../model/types";

export function PersonCell({ official, subtitle }: { official: Official | undefined; subtitle?: string }) {
  if (!official) {
    return null;
  }
  return (
    <div className="person">
      <Avatar size={32} icon={<UserOutlined />} style={{ flexShrink: 0, background: "#e2e8f0", color: "#64748b" }} />
      <div className="person-text">
        <div className="person-name">{official.full_name}</div>
        <div className="person-title">{subtitle ?? official.title}</div>
      </div>
    </div>
  );
}
