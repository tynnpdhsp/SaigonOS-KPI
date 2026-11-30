// SPDX-License-Identifier: Apache-2.0
import { RightOutlined } from "@ant-design/icons";
import { Card } from "antd";
import type { ReactNode } from "react";
import { COLORS } from "../styles/theme";

const TONES = {
  primary: COLORS.primary,
  blue: COLORS.blue,
  amber: COLORS.amber,
  red: COLORS.red,
  teal: COLORS.teal,
} as const;

interface Props {
  icon: ReactNode;
  tone: keyof typeof TONES;
  label: string;
  value: ReactNode;
  footer?: ReactNode;
  loading?: boolean;
  onOpen?: () => void;
}

export function StatCard({ icon, tone, label, value, footer, loading, onOpen }: Props) {
  const open = onOpen && !loading ? onOpen : undefined;
  return (
    <Card
      variant="borderless"
      className={open ? "stat-card stat-link" : "stat-card"}
      loading={loading}
      onClick={open}
      role={open ? "link" : undefined}
      tabIndex={open ? 0 : undefined}
      onKeyDown={open ? (event) => event.key === "Enter" && open() : undefined}
    >
      <div className="stat-top">
        <div>
          <div className="stat-label">{label}</div>
          <div className="stat-value">{value}</div>
        </div>
        <span className="stat-icon" style={{ color: TONES[tone] }}>
          {icon}
        </span>
      </div>
      {(footer || open) && (
        <div className="stat-footer">
          <span className="stat-note">{footer}</span>
          {open && <RightOutlined className="stat-go" />}
        </div>
      )}
    </Card>
  );
}
