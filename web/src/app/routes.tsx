// SPDX-License-Identifier: Apache-2.0
import {
  AppstoreOutlined,
  AuditOutlined,
  BarChartOutlined,
  CommentOutlined,
  ControlOutlined,
  DashboardOutlined,
  FileDoneOutlined,
  FileProtectOutlined,
  LineChartOutlined,
  LockOutlined,
  MessageOutlined,
  ProfileOutlined,
  RiseOutlined,
  SolutionOutlined,
  TableOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import type { ComponentType, ReactNode } from "react";
import type { Directory } from "../model/types";
import { AgentMonitor } from "../pages/AgentMonitor";
import { AnnualDossier } from "../pages/AnnualDossier";
import { AnnualRatings } from "../pages/AnnualRatings";
import { AppealDetail } from "../pages/AppealDetail";
import { CatalogDetail } from "../pages/CatalogDetail";
import { Catalogs } from "../pages/Catalogs";
import { Closing } from "../pages/Closing";
import { Dashboard } from "../pages/Dashboard";
import { FormDetail } from "../pages/FormDetail";
import { MyAnnual } from "../pages/MyAnnual";
import { MyAppeals } from "../pages/MyAppeals";
import { MyForm } from "../pages/MyForm";
import { MyScores } from "../pages/MyScores";
import { MyWork } from "../pages/MyWork";
import { Overview } from "../pages/Overview";
import { Progress } from "../pages/Progress";
import { RequestDetail } from "../pages/RequestDetail";
import { Results } from "../pages/Results";
import { TaskDetail } from "../pages/TaskDetail";
import { TeamAppeals } from "../pages/TeamAppeals";
import { TeamForms } from "../pages/TeamForms";
import { UnitWork } from "../pages/UnitWork";
import { teamLabel } from "./people";

export const BASE = "/apps/kpi/";

export interface PageProps {
  go: (path: string) => void;
  path: string;
}

export interface Route {
  path: string;
  label: string;
  icon?: ReactNode;
  group?: "Cá nhân" | "Giao việc và đánh giá" | "Tổng hợp";
  page: ComponentType<PageProps>;
  pattern?: RegExp;
}

interface RouteSpec extends Omit<Route, "label"> {
  label: string | ((directory: Directory) => string);
  visible?: (directory: Directory) => boolean;
}

const evaluator = (directory: Directory) => directory.evaluates.length > 0;
const overview = (directory: Directory) => directory.personnel || directory.leader;
const personal = (directory: Directory) => !directory.superior;

const ROUTES: RouteSpec[] = [
  { path: "", label: "Tổng quan", icon: <DashboardOutlined />, group: "Cá nhân", page: Overview, visible: personal },
  { path: "my-tasks", label: "Công việc của tôi", icon: <ProfileOutlined />, group: "Cá nhân", page: MyWork, visible: personal },
  { path: "my-forms", label: "Phiếu của tôi", icon: <FileDoneOutlined />, group: "Cá nhân", page: MyForm, visible: personal },
  { path: "my-scores", label: "Điểm của tôi", icon: <LineChartOutlined />, group: "Cá nhân", page: MyScores, visible: personal },
  { path: "annual", label: "Xếp loại năm của tôi", icon: <FileProtectOutlined />, group: "Cá nhân", page: MyAnnual, visible: personal },
  { path: "my-appeals", label: "Kiến nghị của tôi", icon: <CommentOutlined />, group: "Cá nhân", page: MyAppeals, visible: personal },
  { path: "team-tasks", label: teamLabel, icon: <TeamOutlined />, group: "Giao việc và đánh giá", page: UnitWork, visible: evaluator },
  { path: "team-forms", label: "Phiếu cần xác nhận", icon: <AuditOutlined />, group: "Giao việc và đánh giá", page: TeamForms, visible: evaluator },
  {
    path: "team-appeals",
    label: "Giải quyết kiến nghị",
    icon: <MessageOutlined />,
    group: "Giao việc và đánh giá",
    page: TeamAppeals,
    visible: evaluator,
  },
  {
    path: "catalogs",
    label: "Danh mục sản phẩm",
    icon: <AppstoreOutlined />,
    group: "Giao việc và đánh giá",
    page: Catalogs,
    visible: (directory) => directory.personnel || directory.leader || directory.superior,
  },
  {
    path: "progress",
    label: "Theo dõi tiến độ",
    icon: <RiseOutlined />,
    group: "Giao việc và đánh giá",
    page: Progress,
    visible: (directory) => directory.heads || overview(directory),
  },
  { path: "dashboard", label: "Bảng điều khiển", icon: <BarChartOutlined />, group: "Tổng hợp", page: Dashboard, visible: overview },
  {
    path: "results",
    label: "Tổng hợp kết quả",
    icon: <TableOutlined />,
    group: "Tổng hợp",
    page: Results,
    visible: (directory) => directory.heads || overview(directory),
  },
  {
    path: "annual-ratings",
    label: "Xếp loại năm",
    icon: <SolutionOutlined />,
    group: "Tổng hợp",
    page: AnnualRatings,
    visible: (directory) => directory.personnel || directory.leader || directory.superior,
  },
  {
    path: "closing",
    label: (directory) => (directory.periods.at(-1)?.kind === "quarter" ? "Khóa kết quả quý" : "Khóa kết quả tháng"),
    icon: <LockOutlined />,
    group: "Tổng hợp",
    page: Closing,
    visible: (directory) => directory.personnel,
  },
  {
    path: "agent",
    label: "Giám sát trợ lý AI",
    icon: <ControlOutlined />,
    group: "Tổng hợp",
    page: AgentMonitor,
    visible: (directory) => directory.personnel || directory.leader,
  },
  { path: "tasks", label: "Chi tiết công việc", page: TaskDetail, pattern: /^tasks\/\d+$/ },
  { path: "requests", label: "Đề xuất công việc phát sinh", page: RequestDetail, pattern: /^requests\/\d+$/ },
  { path: "forms", label: "Phiếu theo dõi, đánh giá", page: FormDetail, pattern: /^forms\/\d+\/\d+$/ },
  { path: "appeals", label: "Kiến nghị", page: AppealDetail, pattern: /^appeals\/\d+$/ },
  { path: "annual", label: "Xếp loại năm của tôi", page: MyAnnual, pattern: /^annual\/\d+$/ },
  { path: "annual-ratings", label: "Hồ sơ xếp loại năm", page: AnnualDossier, pattern: /^annual-ratings\/\d+$/ },
  { path: "catalogs", label: "Danh mục sản phẩm", page: CatalogDetail, pattern: /^catalogs\/\d+$/ },
];

export function currentPath(): string {
  const path = location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length) : "";
  return path.replace(/\/+$/, "");
}

export function routesFor(directory: Directory): Route[] {
  return ROUTES.filter((route) => !route.visible || route.visible(directory)).map(({ visible: _, label, ...route }) => ({
    ...route,
    label: typeof label === "function" ? label(directory) : label,
  }));
}

export function findRoute(routes: Route[], path: string): Route | undefined {
  return routes.find((route) => (route.pattern ? route.pattern.test(path) : route.path === path));
}

export function idOf(path: string): number {
  return Number(path.split("/").pop());
}
