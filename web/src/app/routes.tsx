// SPDX-License-Identifier: Apache-2.0
import { DashboardOutlined, LineChartOutlined, ProfileOutlined, TeamOutlined } from "@ant-design/icons";
import type { ComponentType, ReactNode } from "react";
import { MyScores } from "../pages/MyScores";
import { MyWork } from "../pages/MyWork";
import { Overview } from "../pages/Overview";
import { UnitWork } from "../pages/UnitWork";

export const BASE = "/apps/kpi/";

export interface PageProps {
  go: (path: string) => void;
}

export interface Route {
  path: string;
  label: string;
  icon: ReactNode;
  group: "Cá nhân" | "Quản lý phòng";
  page: ComponentType<PageProps>;
  heads?: boolean;
}

export const ROUTES: Route[] = [
  { path: "", label: "Tổng quan", icon: <DashboardOutlined />, group: "Cá nhân", page: Overview },
  { path: "my-tasks", label: "Việc của tôi", icon: <ProfileOutlined />, group: "Cá nhân", page: MyWork },
  { path: "my-scores", label: "Điểm của tôi", icon: <LineChartOutlined />, group: "Cá nhân", page: MyScores },
  {
    path: "team-tasks",
    label: "Việc của phòng",
    icon: <TeamOutlined />,
    group: "Quản lý phòng",
    page: UnitWork,
    heads: true,
  },
];

export function currentPath(): string {
  const path = location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length) : "";
  return path.replace(/\/+$/, "");
}

export function routesFor(heads: boolean): Route[] {
  return ROUTES.filter((route) => !route.heads || heads);
}
