// SPDX-License-Identifier: Apache-2.0
import { CloseOutlined, MenuOutlined, QuestionCircleOutlined } from "@ant-design/icons";
import { Button, Grid, Layout, Menu, type MenuProps } from "antd";
import { type ReactNode, useEffect, useState } from "react";
import { BASE, type Route } from "../app/routes";
import { AssistantPanel } from "../components/AssistantPanel";
import { longToday } from "../utils/format";
import { AccountMenu } from "./AccountMenu";
import { NotificationBell } from "./NotificationBell";

interface Props {
  routes: Route[];
  active: string;
  go: (path: string) => void;
  children: ReactNode;
}

function menuItems(routes: Route[]): MenuProps["items"] {
  const groups = [...new Set(routes.flatMap((route) => (route.group ? [route.group] : [])))];
  return groups.map((group) => ({
    type: "group" as const,
    label: group,
    children: routes
      .filter((route) => route.group === group)
      .map((route) => ({ key: route.path, icon: route.icon, label: route.label })),
  }));
}

export function AppLayout({ routes, active, go, children }: Props) {
  const screens = Grid.useBreakpoint();
  const narrow = screens.lg === false;
  const [collapsed, setCollapsed] = useState(false);
  const [asking, setAsking] = useState(false);
  useEffect(() => setCollapsed(narrow), [narrow]);

  function open(path: string) {
    go(path);
    if (narrow) {
      setCollapsed(true);
    }
  }

  return (
    <Layout className="shell">
      <Layout.Sider
        className="sider"
        theme="light"
        width={248}
        collapsedWidth={narrow ? 0 : 76}
        collapsible
        trigger={narrow ? null : undefined}
        collapsed={collapsed}
        onCollapse={setCollapsed}
        style={narrow ? { position: "fixed", zIndex: 20, height: "100vh" } : undefined}
      >
        <div className="brand">
          <img src={`${BASE}logo.svg`} alt="SaigonOS" />
          {!collapsed && <strong className="brand-name">Đánh giá KPI</strong>}
          {narrow && !collapsed && (
            <Button
              type="text"
              className="brand-close"
              icon={<CloseOutlined />}
              onClick={() => setCollapsed(true)}
              aria-label="Đóng menu"
            />
          )}
        </div>
        <Menu mode="inline" selectedKeys={[active]} items={menuItems(routes)} onClick={({ key }) => open(key)} />
      </Layout.Sider>
      <Layout className="main">
        <Layout.Header className="topbar">
          {narrow && (
            <Button type="text" size="large" icon={<MenuOutlined />} onClick={() => setCollapsed(false)} aria-label="Mở menu" />
          )}
          <span className="today">{longToday()}</span>
          <span className="spacer" />
          <Button type="text" size="large" icon={<QuestionCircleOutlined />} onClick={() => setAsking(true)} aria-label="Mở trợ lý">
            {!narrow && "Trợ lý"}
          </Button>
          <NotificationBell go={open} />
          <AccountMenu />
        </Layout.Header>
        <Layout.Content className="content">{children}</Layout.Content>
      </Layout>
      {narrow && !collapsed && <div className="sider-mask" onClick={() => setCollapsed(true)} aria-hidden="true" />}
      <AssistantPanel open={asking} onClose={() => setAsking(false)} />
    </Layout>
  );
}
