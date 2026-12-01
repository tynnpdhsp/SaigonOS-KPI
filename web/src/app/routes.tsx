// SPDX-License-Identifier: Apache-2.0
import { DashboardOutlined, LineChartOutlined, ProfileOutlined, TeamOutlined } from "@ant-design/icons";
import type { ComponentType, ReactNode } from "react";
import { MyScores } from "../pages/MyScores";
import { MyWork } from "../pages/MyWork";
import { Overview } from "../pages/Overview";
import { RequestDetail } from "../pages/RequestDetail";
import { TaskDetail } from "../pages/TaskDetail";
import { UnitWork } from "../pages/UnitWork";

export const BASE = "/apps/kpi/";

export interface PageProps {
  go: (path: string) => void;
  path: string;
}

export interface Route {
  path: string;
  label: string;
  icon?: ReactNode;
  group?: "Cá nhân" | "Quản lý phòng";
  page: ComponentType<PageProps>;
  heads?: boolean;
  pattern?: RegExp;
}

export const ROUTES: Route[] = [
  { path: "", label: "Tổng quan", icon: <DashboardOutlined />, group: "Cá nhân", page: Overview },
  { path: "my-tasks", label: "Công việc của tôi", icon: <ProfileOutlined />, group: "Cá nhân", page: MyWork },
  { path: "my-scores", label: "Điểm của tôi", icon: <LineChartOutlined />, group: "Cá nhân", page: MyScores },
  {
    path: "team-tasks",
    label: "Công việc của phòng",
    icon: <TeamOutlined />,
    group: "Quản lý phòng",
    page: UnitWork,
    heads: true,
  },
  { path: "tasks", label: "Chi tiết công việc", page: TaskDetail, pattern: /^tasks\/\d+$/ },
  { path: "requests", label: "Đề xuất công việc phát sinh", page: RequestDetail, pattern: /^requests\/\d+$/ },
];

export function currentPath(): string {
  const path = location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length) : "";
  return path.replace(/\/+$/, "");
}

export function routesFor(heads: boolean): Route[] {
  return ROUTES.filter((route) => !route.heads || heads);
}

export function findRoute(routes: Route[], path: string): Route | undefined {
  return routes.find((route) => (route.pattern ? route.pattern.test(path) : route.path === path));
}

export function idOf(path: string): number {
  return Number(path.split("/").pop());
}
