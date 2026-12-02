// SPDX-License-Identifier: Apache-2.0
import type { TDocumentDefinitions } from "pdfmake/interfaces.js";
import {
  annualForm,
  FONT,
  FONT_FILES,
  formFileName,
  monthlyForm,
  type AnnualDocument,
  type MonthlyDocument,
} from "../utils/officialForms";
import { rpc } from "./api";
import { sendFile, shareFile, shareFileWithRole } from "./files";

export interface MissingDocument {
  official_id: number;
  version: number;
}

const READERS = ["kpi.to-chuc-can-bo", "kpi.lanh-dao"];

type Engine = typeof import("pdfmake");

let engine: Promise<Engine> | undefined;

function loadEngine(): Promise<Engine> {
  engine ??= import("pdfmake").then((module) => {
    const pdfMake = (module as Engine & { default?: Engine }).default ?? module;
    const folder = new URL(`${import.meta.env.BASE_URL}fonts/`, window.location.origin).href;
    pdfMake.setFonts({
      [FONT]: {
        normal: folder + FONT_FILES.normal,
        bold: folder + FONT_FILES.bold,
        italics: folder + FONT_FILES.italics,
        bolditalics: folder + FONT_FILES.bold,
      },
    });
    return pdfMake;
  });
  return engine;
}

export async function renderPdf(definition: TDocumentDefinitions): Promise<Blob> {
  return (await loadEngine()).createPdf(definition).getBlob();
}

async function store(blob: Blob, name: string, users: string[]): Promise<string> {
  const stored = await sendFile(new File([blob], name, { type: "application/pdf" }));
  if (stored.status !== "clean") {
    throw new Error(`File ${name} bị chặn khi quét mã độc nên chưa lưu được phiếu`);
  }
  for (const user of new Set(users)) {
    await shareFile(stored.id, user);
  }
  for (const role of READERS) {
    await shareFileWithRole(stored.id, role);
  }
  return stored.id;
}

export async function printMonthlyForm(period: number, official: number): Promise<number> {
  const data = await rpc<MonthlyDocument>("monthly_document", { period, official });
  const name = formFileName("monthly", official, `${data.period.kind === "month" ? "thang" : "quy"}-${data.period.number}-${data.period.year}`, data.version);
  const file = await store(await renderPdf(monthlyForm(data)), name, data.share_with);
  return rpc<number>("record_monthly_document", { period, official, result_version: data.version, file });
}

export async function printAnnualForm(official: number, year: number): Promise<number> {
  const data = await rpc<AnnualDocument>("annual_document", { official, year });
  const file = await store(await renderPdf(annualForm(data)), formFileName("annual", official, `nam-${year}`, data.version), data.share_with);
  return rpc<number>("record_annual_document", { official, year, rating_version: data.version, file });
}

export function missingDocuments(period: number): Promise<MissingDocument[]> {
  return rpc<MissingDocument[]>("missing_documents", { period });
}

export async function printMissingForms(period: number, progress?: (done: number, total: number) => void): Promise<number> {
  const missing = await missingDocuments(period);
  for (const [index, item] of missing.entries()) {
    await printMonthlyForm(period, item.official_id);
    progress?.(index + 1, missing.length);
  }
  return missing.length;
}
