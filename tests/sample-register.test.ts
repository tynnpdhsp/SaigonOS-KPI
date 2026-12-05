// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readSheet } from "read-excel-file/universal";
import { nameMasker } from "../web/src/agent/agent.ts";
import { MAX_REGISTER_ROWS, readRegister, registerLines } from "../web/src/agent/catalogDraft.ts";
import { PEOPLE } from "../scripts/sample/data.ts";
import { fullName, isWorkingDay } from "../scripts/sample/generate.ts";
import { REGISTER_COLUMNS, REGISTER_PATH, registerCalendar, registerEntries } from "../scripts/sample/register.ts";

const entries = registerEntries();
const file = () => new Blob([readFileSync(REGISTER_PATH)]);

function isoOf(shown: string): string {
  return `${shown.slice(6, 10)}-${shown.slice(3, 5)}-${shown.slice(0, 2)}`;
}

test("the sample register has about 300 documents on working days over the 12 months from 12/2025 to 11/2026", () => {
  assert.ok(entries.length >= 280 && entries.length <= 320 && entries.length <= MAX_REGISTER_ROWS, String(entries.length));
  const calendar = registerCalendar();
  assert.ok(calendar.get("2026-02-17") === "holiday" && calendar.get("2026-01-10") === "workday");
  for (const entry of entries) {
    assert.ok(isWorkingDay(isoOf(entry.date), calendar), `${entry.symbol} ngày ${entry.date}`);
  }
  const months = [...new Set(entries.map((entry) => isoOf(entry.date).slice(0, 7)))];
  assert.deepEqual(months, ["2025-12", ...Array.from({ length: 11 }, (_, index) => `2026-${String(index + 1).padStart(2, "0")}`)]);
  assert.deepEqual(
    entries.map((entry) => isoOf(entry.date)),
    entries.map((entry) => isoOf(entry.date)).sort(),
  );
});

test("documents are numbered in one sequence per year, starting again from 01 on the first document of 2026", () => {
  const first2026 = entries.findIndex((entry) => entry.date.endsWith("2026"));
  assert.match(entries[first2026]!.symbol, /^01\//);
  assert.ok(entries[first2026 - 1]!.date.endsWith("2025"));
  const numbers = entries.map((entry) => Number(entry.symbol.split("/")[0]));
  numbers.forEach((number, index) => {
    if (index > 0 && index !== first2026) {
      assert.equal(number, numbers[index - 1]! + 1, entries[index]!.symbol);
    }
  });
  assert.equal(new Set(entries.map((entry) => entry.symbol)).size, entries.length);
  assert.ok(entries.every((entry) => /^\d{2,3}\/((QĐ|BC|TB|KH|TTr|HD|GM|GGT)-SKHCN|SKHCN-(VP|KHTC|QLKH|QLCN|CDS))$/.test(entry.symbol)));
});

test("the Excel file in the repository is the register the generator makes, with the 10 columns of Appendix IV of Decree 30/2020", async () => {
  const sheet = await readSheet(file());
  const head = sheet.findIndex((row) => row[2] === REGISTER_COLUMNS[2]);
  assert.deepEqual(sheet[head], REGISTER_COLUMNS);
  assert.deepEqual(sheet[head + 1], REGISTER_COLUMNS.map((_, index) => `(${index + 1})`));
  assert.equal(sheet.slice(0, head).flat().filter(Boolean).join(" | "), "UBND TỈNH X | SỞ KHOA HỌC VÀ CÔNG NGHỆ | SỔ ĐĂNG KÝ VĂN BẢN ĐI | Từ ngày 01/12/2025 đến ngày 30/11/2026");
  const rows = sheet.slice(head + 2);
  assert.deepEqual(
    rows.map((row) => row.slice(0, 8)),
    entries.map((entry) => [entry.symbol, entry.date, entry.title, entry.signer, entry.recipients, entry.archive, entry.copies, entry.sent]),
  );
});

test("the browser reads the file like an uploaded register and keeps only the symbol and the title", async () => {
  const register = await readRegister(file());
  assert.deepEqual(register.errors, []);
  assert.deepEqual(
    register.rows,
    entries.map((entry, index) => ({ stt: index + 1, symbol: entry.symbol.replace(/^[^/]*\//, ""), title: entry.title })),
  );
});

test("names in the titles leave the browser only as codes of officials or as [họ tên]", async () => {
  const masker = nameMasker(PEOPLE.map((person, index) => ({ id: index + 1, full_name: fullName(person) })));
  const lines = registerLines((await readRegister(file())).rows, masker.mask);
  for (const person of PEOPLE) {
    assert.ok(!lines.includes(fullName(person)), fullName(person));
  }
  assert.doesNotMatch(lines, /(?<!\p{L})(Ông|ông|Bà|bà)\s+(?!CC-\d|\[họ tên\])\p{Lu}/u);
  assert.ok((lines.match(/(ông|bà) CC-\d+/g) ?? []).length >= 5);
  assert.ok((lines.match(/(ông|bà) \[họ tên\]/g) ?? []).length >= 5);
});

test("the sample data page gives the size of the register", () => {
  const page = readFileSync(new URL("../docs/sample-data.md", import.meta.url), "utf8");
  assert.match(page, new RegExp(`Sổ có ${entries.length} văn bản và 10 cột`));
});
