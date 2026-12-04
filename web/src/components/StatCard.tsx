// SPDX-License-Identifier: Apache-2.0
import { Card } from "antd";
import type { ReactNode } from "react";

interface Props {
  label: string;
  value: ReactNode;
  footer?: ReactNode;
  loading?: boolean;
  onOpen?: () => void;
}

export function StatCard({ label, value, footer, loading, onOpen }: Props) {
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
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {footer && <div className="stat-note">{footer}</div>}
    </Card>
  );
}
