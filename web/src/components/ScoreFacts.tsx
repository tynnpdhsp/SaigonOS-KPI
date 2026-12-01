// SPDX-License-Identifier: Apache-2.0
import type { TaskScore } from "../model/types";
import { date, number } from "../utils/format";

export function ScoreFacts({ score }: { score: TaskScore | undefined }) {
  if (!score) {
    return <span className="muted">Chưa có số liệu</span>;
  }
  const groups = [
    {
      title: "Số lượng",
      rows: [
        ["(7) Giao, quy đổi", number(score.assigned, 2)],
        ["(8) Hoàn thành", number(score.completed_quantity ?? 0, 2)],
        ["(9) Hoàn thành, quy đổi", number(score.completed, 2)],
      ],
    },
    {
      title: "Tiến độ",
      rows: [
        ["(10) Ngày xong", date(score.completed_on) || "–"],
        ["(11) Ngày chậm", number(score.late_days, 0)],
        ["(12) Đạt, quy đổi", number(score.on_time, 2)],
      ],
    },
    {
      title: "Chất lượng",
      rows: [
        ["(13) Số lần làm lại", number(score.rework_count, 0)],
        ["(14) Đạt, quy đổi", number(score.quality, 2)],
      ],
    },
  ];
  return (
    <div className="score-facts">
      {groups.map((group) => (
        <div key={group.title}>
          <h3 className="block-title">{group.title}</h3>
          <dl>
            {group.rows.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
  );
}
