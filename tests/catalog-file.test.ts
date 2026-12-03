// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { catalogTemplate, parseCatalogRows, readCatalogFile } from "../web/src/utils/catalogFile.ts";
import { TestDatabase } from "./support/database.ts";
import { organization, type Organization } from "./support/fixtures.ts";

let db: TestDatabase;
let org: Organization;

before(async () => {
  db = await TestDatabase.create();
  org = await organization(db);
});

after(async () => {
  await db.drop();
});

test("the template reads back into the 9 columns of Appendix III", async () => {
  const file = await readCatalogFile(await (await catalogTemplate()).arrayBuffer());
  assert.deepEqual(file.errors, []);
  assert.equal(file.products.length, 17);
  assert.deepEqual(
    file.groups,
    [1, 2, 3, 4, 5].map((level) => ({ level, max_points: level * 100 })),
  );
  assert.deepEqual(file.products[0], {
    level: 1,
    task: "Soạn thảo văn bản hành chính đơn giản",
    detail: "Soạn thảo nội dung theo mẫu có sẵn",
    output: "Văn bản",
    points: 5,
    is_standard: true,
  });
  assert.deepEqual(
    file.products.filter((product) => product.is_standard).map((product) => product.task),
    ["Soạn thảo văn bản hành chính đơn giản"],
  );
});

test("importing the template gives the coefficients of the handbook, with 0.6 for issuing documents", async () => {
  const file = await readCatalogFile(await (await catalogTemplate()).arrayBuffer());
  const [catalog] = await db.as(org.hr.caller, "INSERT INTO catalogs (year, name) VALUES (2027, 'Danh mục sản phẩm năm 2027') RETURNING id");
  const [imported] = await db.as(org.hr.caller, "SELECT import_catalog($1, $2::jsonb, $3::jsonb) AS n", [
    catalog!.id,
    JSON.stringify(file.groups),
    JSON.stringify(file.products),
  ]);
  assert.equal(imported!.n, 17);
  const rows = await db.as(org.staffA1.caller, "SELECT task, coefficient::float AS coefficient FROM catalog_products WHERE catalog_id = $1 ORDER BY id", [
    catalog!.id,
  ]);
  const coefficients = Object.fromEntries(rows.map((row) => [row.task, row.coefficient]));
  assert.equal(coefficients["Phát hành văn bản"], 0.6);
  assert.equal(coefficients["Lưu trữ hồ sơ, tài liệu"], 0.8);
  assert.equal(coefficients["Hậu cần phục vụ cuộc họp"], 1.6);
  assert.equal(coefficients["Báo cáo đại hội đảng cấp tỉnh"], 76);
  assert.equal(coefficients["Xây dựng đề án cấp quốc gia"], 100);
});

test("mistakes are reported with the line of the spreadsheet", () => {
  const file = parseCatalogRows([
    ["BẢNG TỔNG HỢP DANH MỤC SẢN PHẨM/CÔNG VIỆC"],
    ["STT", "Nhiệm vụ", "Công việc chi tiết", "Sản phẩm đầu ra", "Phân nhóm", "Khung điểm tối đa", "Điểm chấm", "Hệ số quy đổi", "Ghi chú"],
    ["(1)", "(2)", "(3)", "(4)", "(5)", "(6)", "(7)", "(8)", "(9)"],
    ["I", "XÂY DỰNG THỂ CHẾ", null, null, null, null, null, null, null],
    [1, "Soạn thảo văn bản\nhành chính", null, "Văn bản", "Nhóm 1", 100, 5, 1, "Sản phẩm chuẩn"],
    [2, "Phát hành văn bản", null, "", "N1", "100", "3", null, null],
    [3, "Lưu trữ hồ sơ", null, "Lượt", 1, 120, 4, null, null],
    [4, "Báo cáo", null, "Báo cáo", "Nhóm 2", 200, "250", null, "SP chuẩn"],
    [5, "Họp", null, "Cuộc họp", "Nhóm 6", 100, "tám", null, null],
    [],
  ]);
  assert.deepEqual(file.errors, [
    "Dòng 6: thiếu sản phẩm đầu ra.",
    "Dòng 7: nhóm 1 có khung điểm 120, khác khung 100 ở dòng 5.",
    "Dòng 8: điểm chấm 250 vượt khung điểm tối đa 200.",
    "Dòng 9: phân nhóm phải là Nhóm 1 đến Nhóm 5, điểm chấm phải là số lớn hơn 0.",
  ]);
  assert.equal(file.products[0]?.task, "Soạn thảo văn bản hành chính");
  const twice = parseCatalogRows([
    ["Stt", "Nhiệm vụ"],
    [1, "A", null, "Văn bản", "Nhóm 1", 100, 5, null, "Sản phẩm chuẩn"],
    [2, "B", null, "Văn bản", "Nhóm 1", 100, "2,5", null, "sản phẩm chuẩn"],
  ]);
  assert.deepEqual(twice.errors, ["Các dòng 2, 3 cùng ghi là sản phẩm chuẩn. Mỗi danh mục chỉ có một sản phẩm chuẩn."]);
  assert.equal(twice.products[1]?.points, 2.5);
});

test("a file without the header or without a spreadsheet inside gets a plain message", async () => {
  assert.deepEqual(parseCatalogRows([["Danh sách"], [1, "A"]]).errors, [
    "Không tìm thấy dòng tiêu đề có hai cột “Stt” và “Nhiệm vụ” như file mẫu.",
  ]);
  const broken = await readCatalogFile(new TextEncoder().encode("không phải file Excel").buffer);
  assert.deepEqual(broken.errors, ["Không đọc được file. Hãy chọn file Excel dạng .xlsx theo file mẫu."]);
});
