// SPDX-License-Identifier: Apache-2.0
import { Tooltip } from "antd";
import type { Period, TrendRow, Unit } from "../model/types";
import { number } from "../utils/format";

interface Props {
  rows: TrendRow[];
  periods: Period[];
  units: Map<number, Unit>;
}

const LOW = [236, 253, 245];
const HIGH = [16, 185, 129];

function shade(value: number): string {
  const share = Math.min(Math.max((value - 50) / 50, 0), 1);
  const [r, g, b] = LOW.map((low, index) => Math.round(low + (HIGH[index]! - low) * share));
  return `rgb(${r}, ${g}, ${b})`;
}

function departmentName(id: number, units: Map<number, Unit>): string {
  const unit = units.get(id);
  if (!unit) {
    return "";
  }
  return unit.parent_id === null ? "Trực thuộc cơ quan" : unit.name;
}

export function TrendGrid({ rows, periods, units }: Props) {
  const shown = periods.filter((period) => rows.some((row) => row.period_id === period.id));
  const departments = [...new Set(rows.map((row) => row.department_id))].sort((a, b) => a - b);
  if (shown.length === 0) {
    return <p className="muted">Chưa có điểm của kỳ nào.</p>;
  }
  return (
    <div className="trend-wrap">
      <table className="trend-grid">
        <thead>
          <tr>
            <th scope="col">Phòng</th>
            {shown.map((period) => (
              <th scope="col" key={period.id}>
                {period.kind === "month" ? `T${period.number}` : `Q${period.number}`}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {departments.map((department) => (
            <tr key={department}>
              <th scope="row">{departmentName(department, units)}</th>
              {shown.map((period) => {
                const row = rows.find((item) => item.period_id === period.id && item.department_id === department);
                const value = row?.average ?? null;
                return (
                  <td key={period.id} className={period.status === "open" ? "open" : undefined}>
                    {value === null ? (
                      <span className="muted">–</span>
                    ) : (
                      <Tooltip
                        title={`${departmentName(department, units)}, ${period.kind === "month" ? "tháng" : "quý"} ${period.number}: ${number(value, 2)} điểm, ${row!.scored} người có điểm${period.status === "open" ? ", tạm tính" : ""}`}
                      >
                        <span className="trend-cell" style={{ background: shade(value) }}>
                          {number(value, 1)}
                        </span>
                      </Tooltip>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="trend-legend" aria-hidden="true">
        <span>50</span>
        <span className="trend-ramp" />
        <span>100 điểm</span>
      </div>
    </div>
  );
}
