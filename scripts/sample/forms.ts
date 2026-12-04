// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from "node:url";
import type { TDocumentDefinitions } from "pdfmake/interfaces.js";
import {
  annualForm,
  FONT,
  FONT_FILES,
  FORM_READERS,
  formFileName,
  monthlyForm,
  type AnnualDocument,
  type MonthlyDocument,
} from "../../web/src/utils/officialForms.ts";
import { fail } from "./live.ts";

export function fontFiles(): typeof FONT_FILES {
  const path = (file: string) => fileURLToPath(import.meta.resolve(file));
  return { normal: path(FONT_FILES.normal), bold: path(FONT_FILES.bold), italics: path(FONT_FILES.italics) };
}

export type Render = (definition: TDocumentDefinitions) => Promise<Blob>;

export interface Api {
  rpc<T>(username: string, name: string, body: Record<string, unknown>): Promise<T>;
  store(owner: string, name: string, content: Blob, users: string[], roles: string[]): Promise<string>;
}

export type Print = { printer: string; official: number } & ({ period: number } | { year: number });

export async function pdfRenderer(): Promise<Render> {
  let engine: typeof import("pdfmake");
  let fonts: typeof FONT_FILES;
  try {
    engine = (await import("pdfmake")).default;
    fonts = fontFiles();
  } catch {
    fail("Chưa cài đặt thư viện để in phiếu PDF. Hãy chạy npm ci trong thư mục của ứng dụng rồi chạy lại lệnh.");
  }
  engine.setFonts({ [FONT]: { ...fonts, bolditalics: fonts.bold } });
  engine.setUrlAccessPolicy(() => false);
  engine.setLocalAccessPolicy((path) => Object.values(fonts).includes(path));
  return async (definition) => new Blob([new Uint8Array(await engine.createPdf(definition).getBuffer())], { type: "application/pdf" });
}

export async function missingForms(api: Api, printer: string, periods: number[]): Promise<Print[]> {
  const jobs: Print[] = [];
  for (const period of periods) {
    const missing = await api.rpc<{ official_id: number }[]>(printer, "missing_documents", { period });
    jobs.push(...missing.map((item) => ({ printer, period, official: item.official_id })));
  }
  return jobs;
}

export async function printForm(api: Api, render: Render, job: Print): Promise<number> {
  const { printer, official } = job;
  if ("period" in job) {
    const data = await api.rpc<MonthlyDocument>(printer, "monthly_document", { period: job.period, official });
    const file = await api.store(printer, formFileName(official, data), await render(monthlyForm(data)), data.share_with, FORM_READERS);
    return api.rpc<number>(printer, "record_monthly_document", { period: job.period, official, result_version: data.version, file });
  }
  const data = await api.rpc<AnnualDocument>(printer, "annual_document", { official, year: job.year });
  const file = await api.store(printer, formFileName(official, data), await render(annualForm(data)), data.share_with, FORM_READERS);
  return api.rpc<number>(printer, "record_annual_document", { official, year: job.year, rating_version: data.version, file });
}
