// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { MANAGING_BODY, PEOPLE, SUPERIOR, UNITS } from "../scripts/sample/data.ts";
import { TestDatabase } from "./support/database.ts";

const ROOT = new URL("../", import.meta.url);
const LICENCE_LINE = `<!-- ${["SPDX", "License", "Identifier"].join("-")}: Apache-2.0 -->`;
const PAGES = [
  ...readdirSync(ROOT).filter((name) => name.endsWith(".md")),
  ...readdirSync(new URL("docs/", ROOT), { recursive: true })
    .map(String)
    .filter((name) => name.endsWith(".md"))
    .map((name) => `docs/${name}`),
];

function read(page: string): string {
  return readFileSync(new URL(page, ROOT), "utf8");
}

function anchors(page: string): string[] {
  return read(page)
    .split("\n")
    .filter((line) => /^#{1,6} /.test(line))
    .map((line) =>
      line
        .replace(/^#+ /, "")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s_-]/gu, "")
        .replace(/\s/g, "-"),
    );
}

function tableRows(page: string): string[][] {
  return read(page)
    .split("\n")
    .filter((line) => line.startsWith("| ") && !line.startsWith("|---"))
    .map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));
}

test("every page starts with the licence line and a title", () => {
  for (const page of PAGES) {
    const [first, second] = read(page).split("\n");
    assert.equal(first, LICENCE_LINE, page);
    assert.match(second ?? "", /^# \S/, page);
  }
});

test("links between pages point to files of the repo", () => {
  for (const page of PAGES) {
    for (const [, target] of read(page).matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^(https?:|mailto:|#)/.test(target!)) {
        continue;
      }
      const [file, anchor] = target!.split("#") as [string, string | undefined];
      const url = new URL(file, new URL(page, ROOT));
      assert.ok(existsSync(url), `${page} trỏ tới ${target} không có trong repo`);
      if (anchor !== undefined && file.endsWith(".md")) {
        const linked = url.pathname.slice(new URL(ROOT).pathname.length);
        assert.ok(anchors(decodeURI(linked)).includes(decodeURIComponent(anchor)), `${page} trỏ tới mục ${target} không có trong trang`);
      }
    }
  }
});

test("every image of the user guide is shown on a page", () => {
  const folder = "docs/user-guide/images/";
  const shown = PAGES.filter((page) => page.startsWith("docs/user-guide/")).map(read).join("\n");
  for (const image of readdirSync(new URL(folder, ROOT))) {
    assert.ok(shown.includes(`(images/${image})`), `${folder}${image} không được dùng ở trang nào`);
  }
});

test("the dependency list names each library version once", () => {
  const rows = tableRows("DEPENDENCIES.md").filter((cells) => cells[1] !== "Phiên bản");
  const keys = rows.map((cells) => `${cells[0]} ${cells[1]}`);
  assert.ok(keys.length > 0);
  assert.deepEqual(
    keys.filter((key, index) => keys.indexOf(key) !== index),
    [],
  );
});

test("every default of the configuration has an article in the legal basis page", async () => {
  const db = await TestDatabase.create();
  try {
    const [config] = await db.owner("SELECT * FROM current_config()");
    const value = (column: string): number => Number(config![column]);
    const percent = (column: string): string => `${Math.round(value(column) * 100)}%`;
    const padded = (column: string): string => String(value(column)).padStart(2, "0");
    const expected: [string, RegExp][] = [
      [`${value("general_max")} điểm`, /tiêu chí chung/],
      [`${value("result_max")} điểm`, /kết quả thực hiện nhiệm vụ/],
      [percent("deduction_rate"), /làm lại/],
      [percent("leader_reduced"), /lãnh đạo/],
      [`${value("excellent_from")}, ${value("good_from")}, ${value("pass_from")} điểm`, /Ngưỡng xếp loại/],
      [percent("excellent_cap"), /Tỷ lệ tối đa người/],
      [percent("excellent_cap_outstanding"), /nổi trội/],
      [`${padded("min_months")} tháng`, /tối thiểu/],
      [`Ngày ${value("year_end_day")}/12`, /Mốc chốt năm/],
      [`${padded("appeal_days")} ngày làm việc`, /kiến nghị/],
      [`${value("min_reason_length")} ký tự`, /lý do/],
    ];
    const rows = tableRows("docs/legal-basis.md");
    for (const [shown, meaning] of expected) {
      const row = rows.find((cells) => cells[0] === shown && meaning.test(cells[1] ?? ""));
      assert.ok(row, `trang căn cứ pháp lý thiếu dòng ${shown}`);
      assert.ok((row[2] ?? "").length > 0, `dòng ${shown} chưa có căn cứ`);
    }
  } finally {
    await db.drop();
  }
});

test("the sample data page lists every unit and every account of the command", () => {
  const rows = tableRows("docs/sample-data.md");
  for (const unit of [...UNITS, MANAGING_BODY]) {
    assert.ok(
      rows.some((cells) => cells[0] === `\`${unit.code}\`` && cells[1] === unit.name),
      unit.code,
    );
  }
  const accounts = rows.filter((cells) => cells.length === 5 && cells[0] !== "Tài khoản");
  assert.deepEqual(
    accounts,
    [...PEOPLE, SUPERIOR].map((person) => [
      `\`${person.username}\``,
      `${person.family} ${person.given}`,
      person.title,
      `\`${person.unit}\``,
      person.roles.map((role) => `\`${role}\``).join(", "),
    ]),
  );
});
