// SPDX-License-Identifier: Apache-2.0
import { Select } from "antd";
import { useDirectory } from "../app/directory";
import { periodName } from "../model/status";

export function PeriodSelect({ value, onChange }: { value: number | undefined; onChange: (id: number) => void }) {
  const { periods, current } = useDirectory();
  const year = current?.year ?? periods.at(-1)?.year;
  const options = periods
    .filter((period) => period.year === year)
    .reverse()
    .map((period) => ({ value: period.id, label: periodName(period) }));
  return <Select value={value} onChange={onChange} options={options} style={{ width: 170 }} aria-label="Kỳ đánh giá" />;
}
