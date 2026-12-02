// SPDX-License-Identifier: Apache-2.0
import type { ThemeConfig } from "antd";

export const COLORS = {
  primary: "#047857",
  primarySoft: "#ecfdf5",
  blue: "#2563eb",
  blueSoft: "#eff6ff",
  amber: "#d97706",
  amberSoft: "#fffbeb",
  red: "#dc2626",
  redSoft: "#fef2f2",
  teal: "#0d9488",
  tealSoft: "#f0fdfa",
  text: "#0f172a",
  soft: "#475569",
  line: "#e5e7eb",
  page: "#f5f7fa",
};

const TAGS: Record<string, [string, string]> = {
  green: ["#d9f7be", "#237804"],
  cyan: ["#b5f5ec", "#006d75"],
  gold: ["#fff1b8", "#874d00"],
  orange: ["#ffe7ba", "#873800"],
  volcano: ["#ffd8bf", "#ad2102"],
  red: ["#ffccc7", "#a8071a"],
  blue: ["#bae0ff", "#003eb3"],
};

function tagColors(colors: Record<string, [string, string]>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(colors).flatMap(([name, [background, text]]) => [
      [`${name}1`, background],
      [`${name}-1`, background],
      [`${name}7`, text],
      [`${name}-7`, text],
    ]),
  );
}

export const theme: ThemeConfig = {
  token: {
    colorPrimary: COLORS.primary,
    colorLink: COLORS.primary,
    colorInfo: COLORS.blue,
    colorSuccess: "#16a34a",
    colorWarning: COLORS.amber,
    colorError: COLORS.red,
    colorText: COLORS.text,
    colorTextSecondary: COLORS.soft,
    colorTextTertiary: COLORS.soft,
    colorTextPlaceholder: "#64748b",
    ...tagColors(TAGS),
    colorBorderSecondary: "#eef0f3",
    colorBgLayout: COLORS.page,
    borderRadius: 6,
    borderRadiusLG: 10,
    fontSize: 16,
  },
  components: {
    Layout: {
      siderBg: "#ffffff",
      lightSiderBg: "#ffffff",
      lightTriggerBg: "#ffffff",
      lightTriggerColor: "#475569",
      headerBg: "#ffffff",
      bodyBg: COLORS.page,
      headerHeight: 68,
      headerPadding: "0 24px",
    },
    Menu: {
      itemBg: "#ffffff",
      itemColor: "#334155",
      itemHoverBg: "#f1f5f9",
      itemSelectedBg: COLORS.primarySoft,
      itemSelectedColor: COLORS.primary,
      itemBorderRadius: 8,
      itemHeight: 44,
      itemMarginInline: 12,
      groupTitleColor: "#64748b",
      groupTitleFontSize: 14,
      iconSize: 18,
    },
    Card: {
      headerFontSize: 17,
    },
    Table: {
      headerBg: "#f8fafc",
      headerColor: "#475569",
      headerSplitColor: "transparent",
      rowHoverBg: "#f8fafc",
      cellPaddingBlockMD: 14,
    },
    Segmented: {
      itemSelectedColor: COLORS.primary,
    },
    Tag: {
      defaultBg: "#e2e8f0",
      defaultColor: "#334155",
    },
  },
};
