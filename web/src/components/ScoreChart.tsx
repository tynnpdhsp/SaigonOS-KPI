// SPDX-License-Identifier: Apache-2.0
import type { Config } from "../model/types";
import { COLORS } from "../styles/theme";

export interface ScoreBar {
  key: number;
  label: string;
  total: number | null;
  final: boolean;
}

const WIDTH = 1200;
const HEIGHT = 280;
const TOP = 30;
const BOTTOM = 34;
const LEFT = 44;
const RIGHT = 120;

export function ScoreChart({ bars, config }: { bars: ScoreBar[]; config: Config }) {
  const plot = WIDTH - LEFT - RIGHT;
  const slot = plot / Math.max(bars.length, 1);
  const width = Math.min(46, slot * 0.52);
  const y = (value: number) => TOP + (HEIGHT - TOP - BOTTOM) * (1 - value / 100);
  const lines = [
    { value: config.excellent_from, label: `Xuất sắc ${config.excellent_from}` },
    { value: config.good_from, label: `Tốt ${config.good_from}` },
    { value: config.pass_from, label: `Hoàn thành ${config.pass_from}` },
  ];
  return (
    <svg className="chart" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Tổng điểm từng kỳ, thang 100 điểm">
      {[0, 25, 50, 75, 100].map((value) => (
        <g key={value}>
          <line x1={LEFT} x2={LEFT + plot} y1={y(value)} y2={y(value)} stroke="#eef0f3" />
          <text x={LEFT - 10} y={y(value) + 4} textAnchor="end" fontSize="12" fill={COLORS.soft}>
            {value}
          </text>
        </g>
      ))}
      {lines.map((line) => (
        <g key={line.label}>
          <line x1={LEFT} x2={LEFT + plot} y1={y(line.value)} y2={y(line.value)} stroke="#cbd5e1" strokeDasharray="5 5" />
          <text x={LEFT + plot + 10} y={y(line.value) + 4} fontSize="12" fill={COLORS.soft}>
            {line.label}
          </text>
        </g>
      ))}
      {bars.map((bar, index) => {
        const x = LEFT + slot * index + (slot - width) / 2;
        const total = bar.total ?? 0;
        return (
          <g key={bar.key}>
            {bar.total !== null && (
              <rect
                x={x}
                y={y(total)}
                width={width}
                height={y(0) - y(total)}
                rx={4}
                fill={bar.final ? COLORS.primary : COLORS.primarySoft}
                stroke={bar.final ? undefined : COLORS.primary}
                strokeWidth={bar.final ? undefined : 2}
                strokeDasharray={bar.final ? undefined : "6 4"}
              />
            )}
            <text x={x + width / 2} y={y(total) - 8} textAnchor="middle" fontSize="12" fontWeight="600" fill={COLORS.text}>
              {bar.total === null ? "chưa có" : bar.total.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}
            </text>
            <text x={x + width / 2} y={HEIGHT - 10} textAnchor="middle" fontSize="12" fill={COLORS.soft}>
              {bar.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
