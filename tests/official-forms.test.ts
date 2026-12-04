// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import pdfmake from "pdfmake";
import type { Content, TDocumentDefinitions } from "pdfmake/interfaces.js";
import { fontFiles } from "../scripts/sample/forms.ts";
import {
  annualForm,
  dateLine,
  decimal,
  FONT,
  FONT_FILES,
  formFileName,
  monthlyForm,
  type AnnualDocument,
  type MonthlyDocument,
} from "../web/src/utils/officialForms.ts";

const FONTS = fontFiles();

pdfmake.setFonts({ [FONT]: { ...FONTS, bolditalics: FONTS.bold } });
pdfmake.setUrlAccessPolicy(() => false);
pdfmake.setLocalAccessPolicy((path) => Object.values(FONTS).includes(path));

const HEADER = {
  agency: "Sở Khoa học và Công nghệ tỉnh X",
  place: "X",
  official: { full_name: "Lưu Thị Phương Thảo", title: "Chuyên viên", unit: "Phòng Quản lý công nghệ và đổi mới sáng tạo" },
};

const ITEMS: [string, string, number][] = [
  ["I", "Phẩm chất chính trị, phẩm chất đạo đức, văn hóa thực thi công vụ", 5],
  ["I", "Ý thức kỷ luật, kỷ cương trong thực thi công vụ", 5],
  ["II", "Năng lực chuyên môn, nghiệp vụ theo yêu cầu của vị trí việc làm", 2.5],
  ["II", "Khả năng đáp ứng yêu cầu thực thi nhiệm vụ được giao thường xuyên, đột xuất", 2.5],
  ["II", "Tinh thần trách nhiệm trong thực thi công vụ", 2.5],
  ["II", "Thái độ phục vụ người dân, doanh nghiệp và khả năng phối hợp với đồng nghiệp", 2.5],
  ["III", "Có sản phẩm, giải pháp đột phá, sáng tạo", 2.5],
  ["III", "Sẵn sàng tham gia thực hiện nhiệm vụ chính trị đặc biệt quan trọng", 2.5],
  ["III", "Có tinh thần chịu trách nhiệm trước kết quả công việc", 2.5],
  ["III", "Chủ động đưa ra quyết định trong phạm vi thẩm quyền", 2.5],
];

function monthly(overrides: Partial<MonthlyDocument> = {}): MonthlyDocument {
  return {
    ...HEADER,
    version: 1,
    period: { kind: "month", number: 11, year: 2026 },
    sections: ["I", "II", "III"].map((code) => ({
      code,
      title: `Nhóm tiêu chí ${code}`,
      items: ITEMS.filter(([section]) => section === code).map(([, title, max], index) => ({
        code: String(index + 1),
        title,
        max,
        self: max,
        confirmed: code === "II" && index === 3 ? 2 : max,
        reason: code === "II" && index === 3 ? "Chưa chủ động phối hợp với phòng bạn khi triển khai nhiệm vụ" : null,
      })),
    })),
    general_points: 29.5,
    result_points: 52.4666,
    total: 81.9666,
    strengths: "Hoàn thành phần lớn sản phẩm đúng hạn.",
    weaknesses: "Một số sản phẩm còn chậm so với hạn.",
    comment: "Đồng ý với kết quả tự đánh giá.",
    submitted_at: "2026-11-30T09:42:00Z",
    confirmed_at: "2026-12-01T02:15:00Z",
    evaluator: "Cao Minh Trí",
    share_with: ["u-1", "u-2"],
    revision: null,
    ...overrides,
  };
}

function annual(overrides: Partial<AnnualDocument> = {}): AnnualDocument {
  return {
    ...HEADER,
    version: 1,
    year: 2026,
    periods: [
      ...[1, 2, 3, 4, 5, 6, 8, 9, 10, 11].map((number) => ({ kind: "month" as const, number, total: 80, version: number === 9 ? 2 : 1, absence: null })),
      { kind: "month", number: 7, total: null, version: 1, absence: "maternity" },
    ],
    average: 80,
    months: 10,
    self_level: "good",
    self_at: "2026-12-03T03:05:00Z",
    level: "excellent",
    handling: null,
    decision_number: "125/QĐ-SKHCN",
    decision_date: "2026-12-10",
    rater: "Lê Quang Thịnh",
    share_with: ["u-1", "u-3"],
    appeal: null,
    ...overrides,
  };
}

function texts(node: unknown, found: string[] = []): string[] {
  if (Array.isArray(node)) {
    node.forEach((item) => texts(item, found));
  } else if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      if (key === "text" && typeof value === "string") {
        found.push(value);
      } else if (key !== "canvas" && typeof value === "object") {
        texts(value, found);
      }
    }
  }
  return found;
}

function months(definition: TDocumentDefinitions): unknown[][] {
  const tables = (definition.content as Content[]).filter((item) => typeof item === "object" && "table" in item) as { table: { body: unknown[][] } }[];
  return tables[1]!.table.body;
}

function checked(definition: TDocumentDefinitions): number {
  return JSON.stringify(definition.content).split('"type":"line","x1":1.6').length - 1;
}

async function render(definition: TDocumentDefinitions): Promise<Buffer> {
  return pdfmake.createPdf(definition).getBuffer();
}

test("dates follow the rules of Decree 30 in Vietnam time", () => {
  assert.equal(dateLine("X", "2026-03-05"), "X, ngày 05 tháng 3 năm 2026");
  assert.equal(dateLine("X", "2026-01-15"), "X, ngày 15 tháng 01 năm 2026");
  assert.equal(dateLine("X", "2026-02-09T18:30:00Z"), "X, ngày 10 tháng 02 năm 2026");
  assert.equal(dateLine(null, null), "......, ngày ..... tháng ..... năm .....");
  assert.deepEqual([decimal(2.5, 1), decimal(5, 1), decimal(80, 2, true), decimal(52.4666, 2, true)], ["2,5", "5", "80,00", "52,47"]);
});

test("form 01 holds the parts of the decree in order with the scores and both signers", () => {
  const all = texts(monthlyForm(monthly()).content);
  const order = [
    "Mẫu số 01",
    "SỞ KHOA HỌC VÀ CÔNG NGHỆ TỈNH X",
    "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM",
    "Độc lập - Tự do - Hạnh phúc",
    "PHIẾU THEO DÕI, ĐÁNH GIÁ CÔNG CHỨC",
    "(Kỳ theo dõi, đánh giá: tháng 11 năm 2026)",
    "I. KẾT QUẢ THEO DÕI, ĐÁNH GIÁ THEO TIÊU CHÍ CHUNG",
    "Điểm do cá nhân tự chấm",
    ...ITEMS.map(([, title]) => title),
    "Tổng cộng",
    "II. TỔNG HỢP KẾT QUẢ THEO DÕI, ĐÁNH GIÁ CÔNG CHỨC",
    " 29,50",
    " 52,47",
    " 81,97",
    " Hoàn thành phần lớn sản phẩm đúng hạn.",
    "Điều chỉnh điểm mục II.4 từ 2,5 xuống 2: Chưa chủ động phối hợp với phòng bạn khi triển khai nhiệm vụ.",
    "X, ngày 30 tháng 11 năm 2026",
    "X, ngày 01 tháng 12 năm 2026",
    "CÔNG CHỨC TỰ ĐÁNH GIÁ",
    "CẤP CÓ THẨM QUYỀN\nTHEO DÕI, ĐÁNH GIÁ",
    "Đã gửi trên phần mềm\nlúc 16:42 ngày 30/11/2026",
    "Lưu Thị Phương Thảo",
    "Cao Minh Trí",
  ];
  let position = -1;
  for (const text of order) {
    const next = all.indexOf(text, position + 1);
    assert.ok(next > position, `thiếu hoặc sai thứ tự: ${text}`);
    position = next;
  }
  assert.ok(texts(monthlyForm(monthly({ strengths: null })).content).some((text) => /^ \.{20,}$/.test(text)));
});

test("a self score raised by the evaluator is written as raised on form 01", () => {
  const form = monthly();
  const items = form.sections[1]!.items;
  items[3] = { ...items[3]!, self: 1.5, confirmed: 2, reason: "Chủ động phối hợp với phòng bạn khi triển khai nhiệm vụ" };
  assert.ok(texts(monthlyForm(form).content).includes("Điều chỉnh điểm mục II.4 từ 1,5 lên 2: Chủ động phối hợp với phòng bạn khi triển khai nhiệm vụ."));
});

test("a form printed after an accepted appeal names the new result and the person who decided it", () => {
  const revised = monthlyForm(
    monthly({
      version: 2,
      total: 85.5,
      revision: { appeal: 7, reason: "Văn bản chậm do phòng bạn gửi số liệu trễ", decided_at: "2026-12-12T03:00:00Z", decided_by: "Phạm Văn Hùng" },
    }),
  );
  const all = texts(revised.content);
  assert.ok(all.includes("Kết quả trên được ghi lại khi giải quyết kiến nghị số 7 ngày 12/12/2026 của Phạm Văn Hùng: Văn bản chậm do phòng bạn gửi số liệu trễ."));
  assert.ok(all.includes("Phạm Văn Hùng"));
  assert.ok(all.includes("X, ngày 12 tháng 12 năm 2026"));
  assert.ok(all.includes("Đã giải quyết kiến nghị trên phần mềm\nlúc 10:00 ngày 12/12/2026"));
});

test("form 02 lists twelve months, marks one level in each part and quotes the decision", () => {
  const definition = annualForm(annual());
  const all = texts(definition.content);
  for (const text of ["Mẫu số 02", "PHIẾU XẾP LOẠI CHẤT LƯỢNG CÔNG CHỨC", "Năm 2026", "Tổng điểm trung bình cả năm", "Trung bình của 10 tháng"]) {
    assert.ok(all.includes(text), text);
  }
  const rows = months(definition);
  assert.equal(rows.length, 14);
  assert.deepEqual(texts(rows[7]), ["7", "", "Nghỉ thai sản"]);
  assert.deepEqual(texts(rows[9]), ["9", "80,00", "Sau khi giải quyết kiến nghị"]);
  assert.equal(checked(definition), 2);
  assert.ok(all.includes("Theo Quyết định số 125/QĐ-SKHCN ngày 10/12/2026."));
  assert.ok(all.includes("X, ngày 10 tháng 12 năm 2026"));
  assert.equal(checked(annualForm(annual({ self_level: null }))), 1);
  const quarters = months(annualForm(annual({ periods: [{ kind: "quarter", number: 2, total: 82, version: 1, absence: null }] })));
  assert.deepEqual(texts(quarters[6]), ["6", "82,00", "Kết quả quý 2"]);
});

test("file names carry the period or the year, the official and the version after the first", () => {
  assert.equal(formFileName(21, monthly()), "phieu-danh-gia-thang-11-2026-cong-chuc-21.pdf");
  assert.equal(formFileName(21, monthly({ version: 2 })), "phieu-danh-gia-thang-11-2026-cong-chuc-21-ban-2.pdf");
  assert.equal(formFileName(21, monthly({ period: { kind: "quarter", number: 2, year: 2026 } })), "phieu-danh-gia-quy-2-2026-cong-chuc-21.pdf");
  assert.equal(formFileName(9, annual()), "phieu-xep-loai-nam-2026-cong-chuc-9.pdf");
  assert.equal(formFileName(9, annual({ version: 2 })), "phieu-xep-loai-nam-2026-cong-chuc-9-ban-2.pdf");
});

test("both forms render to PDF files with the embedded Tinos font", async () => {
  for (const definition of [monthlyForm(monthly()), annualForm(annual())]) {
    const pdf = await render(definition);
    assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
    assert.ok(pdf.includes("Tinos-Bold"));
    assert.ok(pdf.length < 200_000, `${pdf.length} byte`);
  }
});

test("the app loads the same Tinos files from npm as the sample data command", () => {
  const source = readFileSync(new URL("../web/src/services/documents.ts", import.meta.url), "utf8");
  for (const file of Object.values(FONT_FILES)) {
    assert.ok(source.includes(`"${file}?url"`), file);
  }
});
