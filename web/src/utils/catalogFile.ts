// SPDX-License-Identifier: Apache-2.0
import { readSheet } from "read-excel-file/universal";
import writeExcelFile, { type SheetData } from "write-excel-file/universal";

export interface ImportedGroup {
  level: number;
  max_points: number;
}

export interface ImportedProduct {
  level: number;
  task: string;
  detail: string | null;
  output: string;
  points: number;
  is_standard: boolean;
}

export interface CatalogFile {
  groups: ImportedGroup[];
  products: ImportedProduct[];
  errors: string[];
}

type Cell = string | number | boolean | Date | null | undefined;

interface TemplateRow {
  task: string;
  detail?: string;
  output: string;
  level: number;
  points: number;
}

export const TEMPLATE_FILE = "mau-danh-muc-san-pham.xlsx";

export const COLUMNS = [
  "Stt",
  "Nhiệm vụ",
  "Công việc chi tiết",
  "Sản phẩm đầu ra",
  "Phân nhóm",
  "Khung điểm tối đa",
  "Điểm chấm",
  "Hệ số quy đổi",
  "Ghi chú",
];

const TEMPLATE: TemplateRow[] = [
  { task: "Soạn thảo văn bản hành chính đơn giản", detail: "Soạn thảo nội dung theo mẫu có sẵn", output: "Văn bản", level: 1, points: 5 },
  { task: "Phát hành văn bản", detail: "Phát hành văn bản đi khi được cấp có thẩm quyền ký duyệt", output: "Lượt", level: 1, points: 3 },
  { task: "Lưu trữ hồ sơ, tài liệu", detail: "Sắp xếp, lưu kho hồ sơ, tài liệu", output: "Lượt", level: 1, points: 4 },
  { task: "Hậu cần phục vụ cuộc họp", detail: "Chuẩn bị giấy mời, xin xe, xin phòng họp và các việc phục vụ cuộc họp", output: "Cuộc họp", level: 1, points: 8 },
  { task: "Báo cáo thông tin, số liệu theo yêu cầu", output: "Báo cáo", level: 2, points: 40 },
  { task: "Chấm điểm Chỉ số cải cách hành chính", output: "Bảng điểm", level: 2, points: 30 },
  { task: "Lập dự toán ngân sách nhà nước năm", output: "Kế hoạch dự toán", level: 2, points: 100 },
  { task: "Biên bản, thông báo xét duyệt báo cáo quyết toán ngân sách", output: "Thông báo", level: 2, points: 50 },
  { task: "Văn bản tham mưu xử lý đơn thư", output: "Văn bản", level: 3, points: 80 },
  { task: "Báo cáo nghiên cứu khoa học cấp tỉnh", output: "Đề án", level: 3, points: 250 },
  { task: "Báo cáo phục vụ Đại hội Đảng đơn vị", output: "Báo cáo", level: 3, points: 260 },
  { task: "Bài phát biểu, trả lời phỏng vấn của lãnh đạo", output: "Văn bản", level: 3, points: 180 },
  { task: "Báo cáo đại hội đảng cấp tỉnh", output: "Báo cáo", level: 4, points: 380 },
  { task: "Xây dựng dự thảo Nghị định", output: "Nghị định", level: 4, points: 400 },
  { task: "Xây dựng thông tư hướng dẫn", output: "Thông tư", level: 4, points: 280 },
  { task: "Xây dựng đề án cấp quốc gia", output: "Đề án", level: 5, points: 500 },
  { task: "Xây dựng Nghị quyết Trung ương", output: "Nghị quyết", level: 5, points: 450 },
];

const LIMITS = { task: 300, detail: 1000, output: 200 };

function text(cell: Cell): string {
  if (cell === null || cell === undefined) {
    return "";
  }
  return String(cell).normalize("NFC").replace(/\s+/g, " ").trim();
}

function folded(cell: Cell): string {
  return text(cell).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");
}

function number(cell: Cell): number | null {
  if (typeof cell === "number") {
    return Number.isFinite(cell) ? cell : null;
  }
  const value = text(cell).replace(/\s/g, "");
  if (!/^\d+([.,]\d+)?$/.test(value)) {
    return null;
  }
  return Number(value.replace(",", "."));
}

function level(cell: Cell): number | null {
  const found = /^(?:nhom|n)?\s*([1-5])$/.exec(folded(cell));
  return found ? Number(found[1]) : null;
}

function headerRow(rows: Cell[][]): { row: number; column: number } | null {
  for (const [index, row] of rows.entries()) {
    const column = row.findIndex((cell) => ["stt", "tt"].includes(folded(cell)));
    if (column >= 0 && folded(row[column + 1]) === "nhiem vu") {
      return { row: index, column };
    }
  }
  return null;
}

export function parseCatalogRows(rows: Cell[][]): CatalogFile {
  const errors: string[] = [];
  const products: ImportedProduct[] = [];
  const frames = new Map<number, { points: number; line: number }>();
  const standards: number[] = [];
  const header = headerRow(rows);
  if (header === null) {
    return { groups: [], products: [], errors: ["Không tìm thấy dòng tiêu đề có hai cột “Stt” và “Nhiệm vụ” như file mẫu."] };
  }
  let first = header.row + 1;
  if (folded(rows[first]?.[header.column]) === "(1)") {
    first += 1;
  }
  for (let index = first; index < rows.length; index += 1) {
    const line = index + 1;
    const cells = Array.from({ length: 9 }, (_, offset) => rows[index]?.[header.column + offset]);
    const [, taskCell, detailCell, outputCell, levelCell, frameCell, pointsCell, , noteCell] = cells;
    if (cells.slice(2).every((cell) => text(cell) === "")) {
      continue;
    }
    const problems: string[] = [];
    const task = text(taskCell);
    const detail = text(detailCell);
    const output = text(outputCell);
    const group = level(levelCell);
    const frame = number(frameCell);
    const points = number(pointsCell);
    if (task === "") {
      problems.push("thiếu nhiệm vụ");
    } else if (task.length > LIMITS.task) {
      problems.push(`nhiệm vụ dài quá ${LIMITS.task} ký tự`);
    }
    if (detail.length > LIMITS.detail) {
      problems.push(`công việc chi tiết dài quá ${LIMITS.detail} ký tự`);
    }
    if (output === "") {
      problems.push("thiếu sản phẩm đầu ra");
    } else if (output.length > LIMITS.output) {
      problems.push(`sản phẩm đầu ra dài quá ${LIMITS.output} ký tự`);
    }
    if (group === null) {
      problems.push("phân nhóm phải là Nhóm 1 đến Nhóm 5");
    }
    if (frame === null || frame <= 0) {
      problems.push("khung điểm tối đa phải là số lớn hơn 0");
    }
    if (points === null || points <= 0) {
      problems.push("điểm chấm phải là số lớn hơn 0");
    } else if (frame !== null && points > frame) {
      problems.push(`điểm chấm ${points} vượt khung điểm tối đa ${frame}`);
    }
    if (group !== null && frame !== null) {
      const known = frames.get(group);
      if (known === undefined) {
        frames.set(group, { points: frame, line });
      } else if (known.points !== frame) {
        problems.push(`nhóm ${group} có khung điểm ${frame}, khác khung ${known.points} ở dòng ${known.line}`);
      }
    }
    if (problems.length > 0) {
      errors.push(`Dòng ${line}: ${problems.join(", ")}.`);
      continue;
    }
    const standard = folded(noteCell).includes("chuan");
    if (standard) {
      standards.push(line);
    }
    products.push({ level: group!, task, detail: detail || null, output, points: points!, is_standard: standard });
  }
  if (products.length === 0 && errors.length === 0) {
    errors.push("File không có sản phẩm nào dưới dòng tiêu đề.");
  }
  if (standards.length === 0 && products.length > 0) {
    errors.push("Chưa có sản phẩm chuẩn. Ghi “Sản phẩm chuẩn” vào cột Ghi chú của dòng đó.");
  }
  if (standards.length > 1) {
    errors.push(`Các dòng ${standards.join(", ")} cùng ghi là sản phẩm chuẩn. Mỗi danh mục chỉ có một sản phẩm chuẩn.`);
  }
  const groups = [...frames.entries()]
    .sort(([a], [b]) => a - b)
    .map(([group, frame]) => ({ level: group, max_points: frame.points }));
  return { groups, products, errors };
}

export async function readCatalogFile(input: Blob | ArrayBuffer): Promise<CatalogFile> {
  let rows: Cell[][];
  try {
    rows = await readSheet(input);
  } catch {
    return { groups: [], products: [], errors: ["Không đọc được file. Hãy chọn file Excel dạng .xlsx theo file mẫu."] };
  }
  return parseCatalogRows(rows);
}

export async function catalogTemplate(): Promise<Blob> {
  const border = { borderStyle: "thin", borderColor: "#000000" } as const;
  const head = { ...border, fontWeight: "bold", align: "center", alignVertical: "center", wrap: true } as const;
  const body = { ...border, alignVertical: "top", wrap: true } as const;
  const first = 5;
  const rows = [
    [{ value: "BẢNG TỔNG HỢP DANH MỤC SẢN PHẨM/CÔNG VIỆC VÀ HỆ SỐ QUY ĐỔI VỀ SẢN PHẨM CHUẨN", fontWeight: "bold", align: "center", columnSpan: 9 }],
    [],
    COLUMNS.map((value) => ({ ...head, value })),
    COLUMNS.map((_, index) => ({ ...border, value: `(${index + 1})`, align: "center" })),
    ...TEMPLATE.map((item, index) => {
      const line = first + index;
      return [
        { ...body, value: index + 1, align: "center" },
        { ...body, value: item.task },
        { ...body, value: item.detail ?? "" },
        { ...body, value: item.output },
        { ...body, value: `Nhóm ${item.level}`, align: "center" },
        { ...body, value: item.level * 100, align: "center" },
        { ...body, value: item.points, align: "center" },
        { ...body, type: "Formula", value: `=ROUND(G${line}/G$${first},1)`, format: "0.0", align: "center" },
        { ...body, value: index === 0 ? "Sản phẩm chuẩn" : "" },
      ];
    }),
  ];
  return writeExcelFile(rows as SheetData, {
    sheet: "Danh mục",
    columns: [{ width: 5 }, { width: 36 }, { width: 36 }, { width: 16 }, { width: 10 }, { width: 10 }, { width: 8 }, { width: 9 }, { width: 16 }],
    stickyRowsCount: 4,
  }).toBlob();
}
