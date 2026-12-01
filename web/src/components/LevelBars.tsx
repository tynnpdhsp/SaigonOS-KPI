// SPDX-License-Identifier: Apache-2.0
import { Tooltip } from "antd";
import { LEVEL_ORDER, LEVELS } from "../model/status";
import type { DashboardSummary } from "../model/types";

export function LevelBars({ summary }: { summary: DashboardSummary | undefined }) {
  const counts = LEVEL_ORDER.map((code) => ({ code, count: summary?.[code] ?? 0 }));
  const scored = counts.reduce((sum, item) => sum + item.count, 0);
  const top = Math.max(...counts.map((item) => item.count), 1);
  return (
    <div className="level-bars">
      {counts.map(({ code, count }) => {
        const share = scored ? Math.round((count / scored) * 1000) / 10 : 0;
        return (
          <Tooltip key={code} title={`${LEVELS[code].label}: ${count} người, ${share.toLocaleString("vi-VN")}% số người có điểm`}>
            <div className="level-row">
              <span className="level-name">{LEVELS[code].label}</span>
              <span className="level-track">
                <span className="level-bar" style={{ width: `${(count / top) * 100}%` }} />
              </span>
              <span className="level-count">
                {count} <span className="muted">({share.toLocaleString("vi-VN")}%)</span>
              </span>
            </div>
          </Tooltip>
        );
      })}
    </div>
  );
}
