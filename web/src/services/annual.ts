// SPDX-License-Identifier: Apache-2.0
import { type AnnualCase, needsPartyOpinion, stageOf } from "../model/annual";
import type {
  AnnualDossier,
  AnnualForm,
  AnnualProposal,
  AnnualRating,
  Directory,
  LevelCode,
  PublishedRating,
  ResultDocument,
} from "../model/types";
import { get, patch, post } from "./api";

export const DOCUMENT_FIELDS = "select=id,kind,official_id,period_id,year,version,file_id,created_by,created_at";

export async function loadAnnual(year: number, { officials, units }: Pick<Directory, "officials" | "units">): Promise<AnnualCase[]> {
  const [proposals, forms, dossiers, ratings] = await Promise.all([
    get<AnnualProposal[]>(`rpc/annual_proposals?year=${year}`),
    get<AnnualForm[]>(`annual_forms?year=eq.${year}`),
    get<AnnualDossier[]>(`annual_dossiers?year=eq.${year}`),
    get<AnnualRating[]>(`annual_ratings?year=eq.${year}&order=version.desc`),
  ]);
  const latest = new Map<number, AnnualRating>();
  for (const rating of ratings) {
    if (!latest.has(rating.official_id)) {
      latest.set(rating.official_id, rating);
    }
  }
  return proposals.flatMap((proposal) => {
    const official = officials.get(proposal.official_id);
    if (!official) {
      return [];
    }
    const base = {
      official,
      proposal,
      form: forms.find((form) => form.official_id === official.id),
      dossier: dossiers.find((dossier) => dossier.official_id === official.id),
      rating: latest.get(official.id),
      needsParty: needsPartyOpinion(official, units),
    };
    return [{ ...base, stage: stageOf(base) }];
  });
}

export function annualHistory(official: number, year: number): Promise<[AnnualRating[], ResultDocument[]]> {
  const filter = `official_id=eq.${official}&year=eq.${year}`;
  return Promise.all([
    get<AnnualRating[]>(`annual_ratings?${filter}&order=version`),
    get<ResultDocument[]>(`result_documents?kind=eq.annual&${filter}&${DOCUMENT_FIELDS}`),
  ]);
}

export function publishedRatings(year: number): Promise<PublishedRating[]> {
  return get<PublishedRating[]>(`rpc/published_ratings?year=${year}`);
}

export async function saveDossier(item: AnnualCase, year: number, values: Partial<AnnualDossier>): Promise<void> {
  if (item.dossier) {
    await patch(`annual_dossiers?official_id=eq.${item.official.id}&year=eq.${year}`, values);
  } else {
    await post("annual_dossiers", { official_id: item.official.id, year, ...values });
  }
}

export interface Decision {
  level: LevelCode;
  decision_number: string;
  decision_date: string;
  handling?: string | null;
}

export async function decideAnnual(official: number, year: number, decision: Decision): Promise<void> {
  await post("annual_ratings", { official_id: official, year, ...decision });
}
