// SPDX-License-Identifier: Apache-2.0
import { Grid, Steps } from "antd";
import { useDirectory } from "../app/directory";
import { raterOf } from "../app/people";
import type { AnnualCase, AnnualStage } from "../model/annual";
import { LEVELS } from "../model/status";
import { date } from "../utils/format";

export function AnnualSteps({ item }: { item: AnnualCase }) {
  const { officials, units } = useDirectory();
  const wide = Grid.useBreakpoint().lg ?? true;
  const { form, dossier, rating } = item;
  const rater = raterOf(item.official, officials, units);
  const steps: { stage: AnnualStage; title: string; content: string }[] = [
    { stage: "form", title: "Lập phiếu", content: form ? `Ngày ${date(form.submitted_at)}` : "Công chức lập Phiếu Mẫu 02" },
    {
      stage: "meeting",
      title: "Họp nhận xét, đánh giá",
      content: dossier?.minutes_file ? "Đã có biên bản họp" : "Tổ chức cán bộ gắn biên bản họp",
    },
    ...(item.needsParty
      ? [
          {
            stage: "party" as const,
            title: "Ý kiến cấp ủy",
            content: dossier?.party_file ? "Đã có ý kiến của cấp ủy" : "Lấy ý kiến của cấp ủy",
          },
        ]
      : []),
    {
      stage: "proposal",
      title: "Tổng hợp, đề xuất",
      content: dossier?.proposed_level ? `Đề xuất ${LEVELS[dossier.proposed_level].label.toLowerCase()}` : "Tổ chức cán bộ đề xuất mức",
    },
    {
      stage: "decision",
      title: "Quyết định, công khai",
      content: rating
        ? `Quyết định số ${rating.decision_number} ngày ${date(rating.decision_date)}`
        : `${rater?.full_name ?? "Người có thẩm quyền"} quyết định`,
    },
  ];
  const current = item.stage === "decided" ? steps.length : steps.findIndex((step) => step.stage === item.stage);
  return (
    <Steps
      className="annual-steps"
      current={current}
      orientation={wide ? "horizontal" : "vertical"}
      titlePlacement={wide ? "vertical" : "horizontal"}
      size="small"
      items={steps.map((step) => ({ title: step.title, content: step.content }))}
    />
  );
}
