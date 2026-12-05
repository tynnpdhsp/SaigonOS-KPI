// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { test } from "node:test";
import writeExcelFile, { type SheetData } from "write-excel-file/universal";
import { nameMasker } from "../web/src/agent/agent.ts";
import { catalogExecutor, checkProposal, type DraftContent, parseRegisterRows, readRegister, redact, registerLines } from "../web/src/agent/catalogDraft.ts";

const HEADER = [
  "Số, ký hiệu văn bản",
  "Ngày tháng văn bản",
  "Tên loại và trích yếu nội dung văn bản",
  "Người ký",
  "Nơi nhận văn bản",
  "Đơn vị, người nhận bản lưu",
  "Số lượng bản",
  "Ngày chuyển",
  "Ký nhận",
  "Ghi chú",
];

const SHEET = [
  ["SỔ ĐĂNG KÝ VĂN BẢN ĐI"],
  HEADER,
  ["(1)", "(2)", "(3)", "(4)", "(5)", "(6)", "(7)", "(8)", "(9)", "(10)"],
  ["12/BC-SKHCN", "05/01/2026", "Báo cáo tình hình thực hiện nhiệm vụ tháng 12 năm 2025", "Lê Quang Thịnh", "UBND tỉnh", "VP, Bùi Minh Quân", 2, null, null, null],
  ["25/SKHCN-QLCN", "12/01/2026", "Công văn V/v trả lời kiến nghị của ông Trần Văn Bình về chuyển giao công nghệ", "Võ Minh Khôi", "Ông Trần Văn Bình", "QLCN, Cao Minh Trí", 1, null, null, null],
  ["", "", "", "", "", "", "", "", "", ""],
  ["31/QĐ-SKHCN", "20/01/2026", "Quyết định thành lập Hội đồng tư vấn xác định nhiệm vụ khoa học cấp tỉnh", "Lê Quang Thịnh", "Các thành viên", "QLKH", 3, null, null, null],
];

const ROWS = 3;

function product(task: string, level: number, scores: [number, number, number, number], rows: number[], standard = false) {
  const [difficulty, process, coordination, scope] = scores;
  return { task, detail: "Các bước chính", output: "Văn bản", level, difficulty, process, coordination, scope, is_standard: standard, rows };
}

const VALID = {
  groups: [
    { level: 1, description: "Văn bản hành chính" },
    { level: 2, description: "Báo cáo, trả lời chuyên môn" },
    { level: 3, description: "Quyết định về một lĩnh vực" },
  ],
  products: [
    product("Báo cáo định kỳ hằng tháng", 2, [10, 12, 9, 10], [1]),
    product("Soạn thảo văn bản hành chính thông thường", 1, [1, 2, 1, 1], [2], true),
    product("Thành lập hội đồng tư vấn nhiệm vụ khoa học", 3, [30, 40, 25, 30], [3]),
  ],
  note: "Xem lại dòng 2",
};

test("the register is read by the columns of the outgoing register in Appendix IV of Decree 30/2020, keeping only the symbol and the title", () => {
  const file = parseRegisterRows(SHEET);
  assert.deepEqual(file.errors, []);
  assert.deepEqual(file.rows, [
    { stt: 1, symbol: "BC-SKHCN", title: "Báo cáo tình hình thực hiện nhiệm vụ tháng 12 năm 2025" },
    { stt: 2, symbol: "SKHCN-QLCN", title: "Công văn V/v trả lời kiến nghị của ông Trần Văn Bình về chuyển giao công nghệ" },
    { stt: 3, symbol: "QĐ-SKHCN", title: "Quyết định thành lập Hội đồng tư vấn xác định nhiệm vụ khoa học cấp tỉnh" },
  ]);
  assert.doesNotMatch(JSON.stringify(file.rows), /Lê Quang Thịnh|Bùi Minh Quân|UBND tỉnh/);
  assert.match(parseRegisterRows([["Trích yếu"], ["Báo cáo"]]).errors[0]!, /Phụ lục IV Nghị định 30\/2020\/NĐ-CP/);
  assert.match(parseRegisterRows([HEADER]).errors[0]!, /không có dòng/);
});

test("an Excel file of the register opens the same way", async () => {
  const sheet = SHEET.map((row) => row.map((value) => (value === null || value === "" ? null : { value }))) as SheetData;
  const blob = await writeExcelFile(sheet).toBlob();
  const file = await readRegister(blob);
  assert.deepEqual(file.errors, []);
  assert.equal(file.rows.length, ROWS);
  assert.match((await readRegister(new Blob(["không phải excel"]))).errors[0]!, /Không đọc được file/);
});

test("names in the titles are hidden before the register is sent to the AI service", () => {
  const mask = nameMasker([{ id: 12, full_name: "Cao Minh Trí" }]).mask;
  assert.equal(redact("V/v trả lời kiến nghị của ông Trần Văn Bình", mask), "V/v trả lời kiến nghị của ông [họ tên]");
  assert.equal(redact("V/v cử Cao Minh Trí và bà Lê Thị Hoa đi công tác", mask), "V/v cử CC-12 và bà [họ tên] đi công tác");
  const lines = registerLines(parseRegisterRows(SHEET).rows, mask);
  assert.equal(lines.split("\n")[1], "2 | SKHCN-QLCN | Công văn V/v trả lời kiến nghị của ông [họ tên] về chuyển giao công nghệ");
  assert.doesNotMatch(lines, /Trần Văn Bình/);
});

test("a complete proposal gets its points from the four criteria and its frequency from the register", () => {
  const checked = checkProposal(VALID, ROWS);
  assert.deepEqual(checked.errors, []);
  const content = checked.content!;
  assert.deepEqual(
    content.groups.map((group) => [group.level, group.max_points, group.description]),
    [
      [1, 100, "Văn bản hành chính"],
      [2, 200, "Báo cáo, trả lời chuyên môn"],
      [3, 300, "Quyết định về một lĩnh vực"],
    ],
  );
  assert.deepEqual(
    content.products.map((item) => [item.level, item.points, item.is_standard, item.frequency]),
    [
      [1, 5, true, "1 văn bản/năm"],
      [2, 41, false, "1 văn bản/năm"],
      [3, 125, false, "1 văn bản/năm"],
    ],
  );
  const monthly = checkProposal({ ...VALID, products: [product("Báo cáo tháng", 1, [1, 2, 1, 1], Array.from({ length: 30 }, (_, i) => i + 1), true)] }, 30);
  assert.equal(monthly.content!.products[0]!.frequency, "bình quân 2,5 văn bản/tháng");
});

test("the checks tell the agent exactly what to fix", () => {
  const errors = (raw: Record<string, unknown>) => checkProposal(raw, ROWS).errors.join("\n");
  assert.match(errors({ ...VALID, products: VALID.products.slice(0, 2) }), /Còn 1 dòng chưa thuộc sản phẩm nào: 3\./);
  assert.match(errors({ ...VALID, products: [...VALID.products, product("Lặp", 1, [1, 1, 1, 1], [3])] }), /thuộc nhiều sản phẩm: 3/);
  assert.match(errors({ ...VALID, products: [product("Báo cáo", 2, [3, 12, 9, 10], [1]), ...VALID.products.slice(1)] }), /Nhóm 2 có tiêu chí mức độ khó là 3, ngoài khoảng 8 đến 25/);
  assert.match(errors({ ...VALID, products: VALID.products.map((item) => ({ ...item, is_standard: false })) }), /đúng một sản phẩm chuẩn, hiện có 0/);
  assert.match(errors({ ...VALID, products: VALID.products.map((item) => ({ ...item, is_standard: true })) }), /hiện có 3/);
  assert.match(errors({ ...VALID, products: [{ ...VALID.products[0], level: 7 }, ...VALID.products.slice(1)] }), /thuộc một nhóm từ 1 đến 5/);
  assert.match(errors({ ...VALID, products: [{ ...VALID.products[0], rows: [1, 9] }, ...VALID.products.slice(1)] }), /dòng 9 không có trong sổ/);
  const tiny = checkProposal(
    { ...VALID, products: [product("Chuẩn lớn", 5, [125, 125, 125, 125], [1, 2], true), product("Rất nhỏ", 1, [1, 1, 1, 1], [3])] },
    ROWS,
  );
  assert.match(tiny.errors.join("\n"), /hệ số quy đổi nhỏ hơn 0,1/);
  assert.equal(checkProposal({ products: [] }, ROWS).content, null);
});

test("while drafting a catalog the agent can only read the old catalog and save a draft proposal", async () => {
  const saved: DraftContent[] = [];
  const reads: string[] = [];
  const session = catalogExecutor(
    async (name) => {
      reads.push(name);
      return { san_pham: [] };
    },
    ROWS,
    async (content) => {
      saved.push(content);
      return 41;
    },
  );
  await assert.rejects(session.execute("truy_van", { bang: "assignments" }), /chỉ được dùng danh_muc_san_pham và luu_de_xuat_danh_muc/);
  await assert.rejects(session.execute("diem_thang", { nam: 2026, thang: 11 }), /chỉ được dùng/);
  await session.execute("danh_muc_san_pham", { nam: 2026 });
  const refused = (await session.execute("luu_de_xuat_danh_muc", { ...VALID, products: VALID.products.slice(0, 2) })) as Record<string, unknown>;
  assert.match(JSON.stringify(refused.loi), /Còn 1 dòng/);
  assert.equal(saved.length, 0);
  assert.equal(session.saved(), null);
  const accepted = (await session.execute("luu_de_xuat_danh_muc", VALID)) as Record<string, unknown>;
  assert.equal(accepted.da_luu, true);
  assert.equal(session.saved(), 41);
  assert.equal(saved.length, 1);
  assert.deepEqual(reads, ["danh_muc_san_pham"]);
});
