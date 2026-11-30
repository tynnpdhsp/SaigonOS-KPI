// SPDX-License-Identifier: Apache-2.0
import { Progress, Skeleton } from "antd";
import type { Config, Score } from "../model/types";
import { COLORS } from "../styles/theme";
import { percent, points } from "../utils/format";

const PARTS = [
  { key: "a", label: "Số lượng (a)" },
  { key: "b", label: "Chất lượng (b)" },
  { key: "c", label: "Tiến độ (c)" },
] as const;

interface Props {
  score: Score | undefined;
  config: Config;
  loading?: boolean;
}

export function ScoreGauge({ score, config, loading }: Props) {
  const result = score?.result_points ?? null;
  if (loading) {
    return <Skeleton active paragraph={{ rows: 7 }} />;
  }
  return (
    <div className="gauge">
      <div className="gauge-ring">
        <Progress
          type="dashboard"
          percent={result === null ? 0 : Math.min((result / config.result_max) * 100, 100)}
          size={168}
          strokeWidth={9}
          strokeColor={COLORS.primary}
          format={() => (
            <div className="gauge-center">
              <div className="gauge-value">{points(result)}</div>
              <div className="gauge-unit">trên {config.result_max} điểm kết quả</div>
            </div>
          )}
        />
      </div>
      {result === null && (
        <p className="gauge-note">
          Chưa tính được điểm kết quả, vì kỳ này chưa có công việc được giao hoặc còn người trong phạm vi phụ trách chưa có
          điểm.
        </p>
      )}
      <div className="gauge-parts">
        {PARTS.map((part) => {
          const value = score?.[part.key] ?? null;
          return (
            <div className="gauge-part" key={part.key}>
              <div className="gauge-part-head">
                <span>{part.label}</span>
                <strong>{percent(value)}</strong>
              </div>
              <Progress
                percent={value === null ? 0 : Math.min(value * 100, 100)}
                showInfo={false}
                size="small"
                strokeColor={COLORS.primary}
              />
            </div>
          );
        })}
      </div>
      <div className="gauge-foot">
        <span>Tiêu chí chung</span>
        <strong>
          {score?.general_points === null || score?.general_points === undefined
            ? "chưa chấm"
            : `${points(score.general_points)} / ${config.general_max}`}
        </strong>
      </div>
      <div className="gauge-foot">
        <span>Tổng tạm tính</span>
        <strong>{points(score?.total)}</strong>
      </div>
    </div>
  );
}
