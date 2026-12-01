// SPDX-License-Identifier: Apache-2.0
import { Button, Result } from "antd";
import { useDirectory } from "../app/directory";
import type { PageProps } from "../app/routes";
import { type FormMode, FormSheet } from "../components/FormSheet";
import { PageHead } from "../components/PageHead";
import { periodName } from "../model/status";

export function FormDetail({ go, path }: PageProps) {
  const { me, periods, officials, evaluates } = useDirectory();
  const [, periodPart, officialPart] = path.split("/");
  const period = periods.find((item) => item.id === Number(periodPart));
  const official = officials.get(Number(officialPart));
  if (!period || !official) {
    return (
      <Result
        status="404"
        title="Không có phiếu này"
        subTitle="Kỳ đánh giá hoặc công chức không còn trong danh sách."
        extra={<Button onClick={() => go("")}>Về trang tổng quan</Button>}
      />
    );
  }
  const mode: FormMode = official.id === me.id ? "self" : evaluates.some((person) => person.id === official.id) ? "review" : "view";
  return (
    <>
      <PageHead title={official.id === me.id ? "Phiếu đánh giá của tôi" : `Phiếu đánh giá của ${official.full_name}`} text={periodName(period)}>
        {mode === "review" && <Button onClick={() => go(`team-forms?period=${period.id}`)}>Danh sách phiếu cần xác nhận</Button>}
      </PageHead>
      <FormSheet key={`${period.id}:${official.id}`} period={period} official={official} mode={mode} go={go} />
    </>
  );
}
