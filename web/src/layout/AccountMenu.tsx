// SPDX-License-Identifier: Apache-2.0
import { DownOutlined, LogoutOutlined, ReadOutlined, SettingOutlined, UserOutlined } from "@ant-design/icons";
import { Avatar, Dropdown, type MenuProps } from "antd";
import { useDirectory } from "../app/directory";
import { BASE } from "../app/routes";
import { ACCOUNT_PAGE, logout, username } from "../services/auth";
import { COLORS } from "../styles/theme";
import { GUIDE } from "../utils/guide";

const ITEMS: MenuProps["items"] = [
  { key: "account", icon: <SettingOutlined />, label: "Tài khoản và mật khẩu" },
  { key: "guide", icon: <ReadOutlined />, label: "Hướng dẫn sử dụng" },
  { type: "divider" },
  { key: "logout", icon: <LogoutOutlined />, label: "Đăng xuất" },
];

function choose({ key }: { key: string }) {
  if (key === "account") {
    window.open(ACCOUNT_PAGE, "_blank", "noopener");
  } else if (key === "guide") {
    window.open(`${BASE}${GUIDE}`, "_blank", "noopener");
  } else if (key === "logout") {
    logout();
  }
}

export function AccountMenu() {
  const { me, unit } = useDirectory();
  const avatar = (size: number) => (
    <Avatar size={size} icon={<UserOutlined />} style={{ flexShrink: 0, background: COLORS.primarySoft, color: COLORS.primary }} />
  );
  return (
    <Dropdown
      trigger={["click"]}
      placement="bottomRight"
      menu={{ items: ITEMS, onClick: choose }}
      popupRender={(menu) => (
        <div className="account-panel">
          <div className="account-head">
            {avatar(44)}
            <div>
              <strong>{me.full_name}</strong>
              <span>{username()}</span>
            </div>
          </div>
          <dl className="account-facts">
            <dt>Chức vụ</dt>
            <dd>{me.title}</dd>
            <dt>Đơn vị</dt>
            <dd>{unit?.name ?? "Chưa có"}</dd>
          </dl>
          {menu}
        </div>
      )}
    >
      <button type="button" className="account">
        {avatar(38)}
        <span className="account-text">
          <strong>{me.full_name}</strong>
          <span>{me.title}</span>
        </span>
        <DownOutlined className="account-caret" />
      </button>
    </Dropdown>
  );
}
