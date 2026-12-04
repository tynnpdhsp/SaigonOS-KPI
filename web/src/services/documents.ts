// SPDX-License-Identifier: Apache-2.0
import bold from "@expo-google-fonts/tinos/700Bold/Tinos_700Bold.ttf?url";
import normal from "@expo-google-fonts/tinos/400Regular/Tinos_400Regular.ttf?url";
import italics from "@expo-google-fonts/tinos/400Regular_Italic/Tinos_400Regular_Italic.ttf?url";
import type { TDocumentDefinitions } from "pdfmake/interfaces.js";
import {
  annualForm,
  FONT,
  FORM_READERS,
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

type Engine = typeof import("pdfmake");

let engine: Promise<Engine> | undefined;

function loadEngine(): Promise<Engine> {
  engine ??= import("pdfmake").then((module) => {
    const pdfMake = (module as Engine & { default?: Engine }).default ?? module;
    const url = (path: string) => new URL(path, window.location.origin).href;
    pdfMake.setFonts({
      [FONT]: { normal: url(normal), bold: url(bold), italics: url(italics), bolditalics: url(bold) },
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
  for (const role of FORM_READERS) {
    await shareFileWithRole(stored.id, role);
  }
  return stored.id;
}

export async function printMonthlyForm(period: number, official: number): Promise<number> {
  const data = await rpc<MonthlyDocument>("monthly_document", { period, official });
  const file = await store(await renderPdf(monthlyForm(data)), formFileName(official, data), data.share_with);
  return rpc<number>("record_monthly_document", { period, official, result_version: data.version, file });
}

export async function printAnnualForm(official: number, year: number): Promise<number> {
  const data = await rpc<AnnualDocument>("annual_document", { official, year });
  const file = await store(await renderPdf(annualForm(data)), formFileName(official, data), data.share_with);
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
