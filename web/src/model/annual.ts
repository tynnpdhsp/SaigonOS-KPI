// SPDX-License-Identifier: Apache-2.0
import type { AnnualDossier, AnnualForm, AnnualProposal, AnnualRating, LevelCode, Official, Unit } from "./types";

export type AnnualStage = "ineligible" | "form" | "meeting" | "party" | "proposal" | "decision" | "decided";

export const ANNUAL_STAGE: Record<AnnualStage, { label: string; color: string }> = {
  ineligible: { label: "Không xếp loại", color: "default" },
  form: { label: "Chưa lập phiếu", color: "default" },
  meeting: { label: "Chờ họp nhận xét", color: "gold" },
  party: { label: "Chờ ý kiến cấp ủy", color: "gold" },
  proposal: { label: "Chờ đề xuất", color: "gold" },
  decision: { label: "Chờ quyết định", color: "blue" },
  decided: { label: "Đã quyết định", color: "green" },
};

export const ANNUAL_ORDER: AnnualStage[] = ["decision", "proposal", "party", "meeting", "form", "decided", "ineligible"];

export interface AnnualCase {
  official: Official;
  proposal: AnnualProposal | undefined;
  form: AnnualForm | undefined;
  dossier: AnnualDossier | undefined;
  rating: AnnualRating | undefined;
  needsParty: boolean;
  stage: AnnualStage;
}

export function needsPartyOpinion(official: Official, units: Map<number, Unit>): boolean {
  return units.get(official.unit_id)?.parent_id === null && official.role !== "staff";
}

export function stageOf(item: Omit<AnnualCase, "stage">): AnnualStage {
  if (item.rating) {
    return "decided";
  }
  if (item.proposal && !item.proposal.eligible) {
    return "ineligible";
  }
  if (!item.form) {
    return "form";
  }
  if (!item.dossier?.minutes_file) {
    return "meeting";
  }
  if (item.needsParty && !item.dossier.party_file) {
    return "party";
  }
  return item.dossier.proposed_at ? "decision" : "proposal";
}

export function allowedLevels(proposal: AnnualProposal | undefined): LevelCode[] | undefined {
  if (!proposal) {
    return undefined;
  }
  if (!proposal.eligible || !proposal.proposed_level) {
    return [];
  }
  return proposal.capped || proposal.proposed_level === "excellent" ? ["excellent", "good"] : [proposal.proposed_level];
}

export function scoreLevel(proposal: AnnualProposal | undefined): LevelCode | null {
  if (!proposal?.eligible) {
    return null;
  }
  return proposal.capped ? "excellent" : proposal.proposed_level;
}
