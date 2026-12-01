// SPDX-License-Identifier: Apache-2.0
import { useDirectory } from "../app/directory";
import type { PageProps } from "../app/routes";
import { FormSheet } from "../components/FormSheet";
import { PageHead } from "../components/PageHead";
import { PeriodSelect } from "../components/PeriodSelect";
import { Strip } from "../components/Strip";
import { useQueryParam } from "../hooks/useQueryParam";
import { pendingPeriod } from "../model/status";

export function MyForm({ go }: PageProps) {
  const { me, periods, current } = useDirectory();
  const [periodParam, setPeriodParam] = useQueryParam("period");
  const fallback = pendingPeriod(periods, current);
  const periodId = periods.some((item) => item.id === Number(periodParam)) ? Number(periodParam) : fallback?.id;
  const period = periods.find((item) => item.id === periodId);
  return (
    <>
      <PageHead
        title="Phiếu đánh giá của tôi"
        text="Phiếu theo dõi, đánh giá công chức theo Mẫu số 01 của Nghị định 335/2025/NĐ-CP."
      >
        <PeriodSelect value={periodId} onChange={(id) => setPeriodParam(String(id))} />
      </PageHead>
      {period ? <FormSheet key={period.id} period={period} official={me} mode="self" go={go} /> : <Strip>Chưa có kỳ đánh giá nào.</Strip>}
    </>
  );
}
