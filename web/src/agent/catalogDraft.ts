// SPDX-License-Identifier: Apache-2.0
import { readSheet } from "read-excel-file/universal";

type Cell = string | number | boolean | Date | null | undefined;
type Executor = (name: string, args: Record<string, unknown>) => Promise<unknown>;

export interface RegisterRow {
  stt: number;
  symbol: string;
  title: string;
}

export interface RegisterFile {
  rows: RegisterRow[];
  errors: string[];
}

export interface DraftGroup {
  level: number;
  max_points: number;
  description: string | null;
}

export interface DraftProduct {
  task: string;
  detail: string | null;
  output: string;
  level: number;
  difficulty: number;
  process: number;
  coordination: number;
  scope: number;
  points: number;
  is_standard: boolean;
  rows: number[];
  frequency: string;
}

export interface DraftContent {
  groups: DraftGroup[];
  products: DraftProduct[];
  note: string;
  source_rows: number;
}

export const MAX_REGISTER_ROWS = 2000;
export const GROUP_MAX: Readonly<Record<number, number>> = Object.freeze({ 1: 100, 2: 200, 3: 300, 4: 400, 5: 500 });
export const CRITERIA_RANGE: Readonly<Record<number, readonly [number, number]>> = Object.freeze({
  1: [1, 3],
  2: [8, 25],
  3: [20, 65],
  4: [70, 100],
  5: [110, 125],
});
const CRITERIA = ["difficulty", "process", "coordination", "scope"] as const;
const CRITERIA_NAMES = { difficulty: "mức độ khó", process: "quy trình, thời gian", coordination: "phạm vi phối hợp", scope: "phạm vi áp dụng" };
const TITLE_HEADER = "tên loại và trích yếu nội dung văn bản";
const SYMBOL_HEADER = "số, ký hiệu văn bản";
const HONORIFIC = /(^|[\s,;(])((?:[ÔôOo]ng|[Bb]à|[Aa]nh|[Cc]hị|[Đđ]ồng chí|[Đđ]\/c)\s+)(\p{Lu}\p{Ll}*(?:\s+\p{Lu}\p{Ll}*){0,4})/gu;

export const PROPOSAL_TOOL = {
  type: "function" as const,
  function: {
    name: "luu_de_xuat_danh_muc",
    description:
      "Lưu đề xuất danh mục sản phẩm dạng nháp để tổ chức cán bộ xem lại. Gửi toàn bộ đề xuất mỗi lần gọi. Ứng dụng tự cộng 4 tiêu chí thành điểm và kiểm tra đủ dòng, khoảng điểm, sản phẩm chuẩn. Nếu nhận về lỗi thì sửa rồi gọi lại.",
    parameters: {
      type: "object",
      properties: {
        groups: {
          type: "array",
          description: "Các nhóm có sản phẩm, mỗi nhóm một mô tả ngắn",
          items: {
            type: "object",
            properties: { level: { type: "integer", minimum: 1, maximum: 5 }, description: { type: "string" } },
            required: ["level", "description"],
            additionalProperties: false,
          },
        },
        products: {
          type: "array",
          items: {
            type: "object",
            properties: {
              task: { type: "string", description: "Nhiệm vụ" },
              detail: { type: "string", description: "Công việc chi tiết, các bước chính viết ngắn" },
              output: { type: "string", description: "Sản phẩm đầu ra" },
              level: { type: "integer", minimum: 1, maximum: 5 },
              difficulty: { type: "number", description: "Mức độ khó và yêu cầu tính sáng tạo" },
              process: { type: "number", description: "Quy trình, khối lượng thực hiện, thời gian hao phí" },
              coordination: { type: "number", description: "Phạm vi yêu cầu phối hợp" },
              scope: { type: "number", description: "Phạm vi áp dụng hoặc cấp có thẩm quyền phê duyệt" },
              is_standard: { type: "boolean" },
              rows: { type: "array", items: { type: "integer" }, description: "Số thứ tự các dòng của sổ thuộc sản phẩm này" },
            },
            required: ["task", "detail", "output", "level", "difficulty", "process", "coordination", "scope", "is_standard", "rows"],
            additionalProperties: false,
          },
        },
        note: { type: "string", description: "Những điểm tổ chức cán bộ cần xem lại" },
      },
      required: ["groups", "products", "note"],
      additionalProperties: false,
    },
  },
};

function text(cell: Cell): string {
  if (cell === null || cell === undefined) {
    return "";
  }
  if (cell instanceof Date) {
    return cell.toISOString().slice(0, 10);
  }
  return String(cell).replace(/\s+/g, " ").trim();
}

function header(cell: Cell): string {
  return text(cell).toLowerCase().normalize("NFC");
}

export function parseRegisterRows(sheet: Cell[][]): RegisterFile {
  const head = sheet.slice(0, 15).findIndex((row) => row.some((cell) => header(cell) === TITLE_HEADER));
  if (head < 0) {
    return {
      rows: [],
      errors: [`Không thấy cột "Tên loại và trích yếu nội dung văn bản" của sổ đăng ký văn bản đi theo Phụ lục IV Nghị định 30/2020/NĐ-CP.`],
    };
  }
  const titles = sheet[head]!.findIndex((cell) => header(cell) === TITLE_HEADER);
  const symbols = sheet[head]!.findIndex((cell) => header(cell) === SYMBOL_HEADER);
  const rows: RegisterRow[] = [];
  for (const row of sheet.slice(head + 1)) {
    const title = text(row[titles]);
    if (!title || /^\(\d+\)$/.test(title)) {
      continue;
    }
    const symbol = symbols < 0 ? "" : text(row[symbols]).replace(/^[^/]*\//, "");
    rows.push({ stt: rows.length + 1, symbol: symbol.slice(0, 40), title: title.slice(0, 300) });
  }
  const errors: string[] = [];
  if (rows.length === 0) {
    errors.push("Sổ không có dòng văn bản nào.");
  }
  if (rows.length > MAX_REGISTER_ROWS) {
    errors.push(`Sổ có ${rows.length} dòng, nhiều hơn ${MAX_REGISTER_ROWS} dòng mà agent đọc được trong một lần.`);
  }
  return { rows, errors };
}

export async function readRegister(input: Blob | ArrayBuffer): Promise<RegisterFile> {
  let sheet: Cell[][];
  try {
    sheet = await readSheet(input);
  } catch {
    return { rows: [], errors: ["Không đọc được file. Hãy chọn file Excel dạng .xlsx xuất từ sổ đăng ký văn bản đi."] };
  }
  return parseRegisterRows(sheet);
}

export function redact(value: string, mask: (text: string) => string): string {
  return mask(value).replace(HONORIFIC, (_, before: string, title: string) => `${before}${title}[họ tên]`);
}

export function registerLines(rows: RegisterRow[], mask: (text: string) => string): string {
  return rows.map((row) => `${row.stt} | ${row.symbol || "-"} | ${redact(row.title, mask)}`).join("\n");
}

function frequency(count: number): string {
  if (count >= 12) {
    return `bình quân ${(Math.round((count / 12) * 10) / 10).toLocaleString("vi-VN")} văn bản/tháng`;
  }
  return `${count} văn bản/năm`;
}

function label(product: Record<string, unknown>, index: number): string {
  return typeof product.task === "string" && product.task.trim() ? `"${product.task.trim().slice(0, 80)}"` : `số ${index + 1}`;
}

export function checkProposal(raw: Record<string, unknown>, rowCount: number): { errors: string[]; content: DraftContent | null } {
  const errors: string[] = [];
  const products = Array.isArray(raw.products) ? (raw.products as Record<string, unknown>[]) : [];
  if (products.length === 0) {
    return { errors: ["Đề xuất chưa có sản phẩm nào."], content: null };
  }
  if (products.length > 150) {
    errors.push(`Đề xuất có ${products.length} sản phẩm, quá nhiều cho một danh mục. Hãy gộp các sản phẩm cùng nhiệm vụ.`);
  }
  const seen = new Map<number, number>();
  const drafts: DraftProduct[] = [];
  products.forEach((product, index) => {
    const name = label(product, index);
    const level = product.level;
    if (typeof level !== "number" || !Number.isInteger(level) || !(level in GROUP_MAX)) {
      errors.push(`Sản phẩm ${name} phải thuộc một nhóm từ 1 đến 5.`);
      return;
    }
    const task = typeof product.task === "string" ? product.task.trim() : "";
    const output = typeof product.output === "string" ? product.output.trim() : "";
    const detail = typeof product.detail === "string" && product.detail.trim() ? product.detail.trim() : null;
    if (task.length < 1 || task.length > 300) {
      errors.push(`Sản phẩm ${name} cần nhiệm vụ dài từ 1 đến 300 ký tự.`);
    }
    if (output.length < 1 || output.length > 200) {
      errors.push(`Sản phẩm ${name} cần sản phẩm đầu ra dài từ 1 đến 200 ký tự.`);
    }
    if (detail && detail.length > 1000) {
      errors.push(`Công việc chi tiết của sản phẩm ${name} dài quá 1000 ký tự.`);
    }
    const [low, high] = CRITERIA_RANGE[level]!;
    const scores = CRITERIA.map((key) => product[key]);
    CRITERIA.forEach((key, position) => {
      const score = scores[position];
      if (typeof score !== "number" || !Number.isFinite(score) || score < low || score > high) {
        errors.push(`Sản phẩm ${name} ở Nhóm ${level} có tiêu chí ${CRITERIA_NAMES[key]} là ${String(score)}, ngoài khoảng ${low} đến ${high}.`);
      }
    });
    const rows = Array.isArray(product.rows) ? product.rows : [];
    for (const row of rows) {
      if (typeof row !== "number" || !Number.isInteger(row) || row < 1 || row > rowCount) {
        errors.push(`Sản phẩm ${name} có dòng ${String(row)} không có trong sổ.`);
      } else {
        seen.set(row, (seen.get(row) ?? 0) + 1);
      }
    }
    const points = Math.round(scores.reduce<number>((sum, score) => sum + (typeof score === "number" ? score : 0), 0) * 10) / 10;
    drafts.push({
      task,
      detail,
      output,
      level,
      difficulty: Number(scores[0]),
      process: Number(scores[1]),
      coordination: Number(scores[2]),
      scope: Number(scores[3]),
      points,
      is_standard: product.is_standard === true,
      rows: rows.filter((row): row is number => typeof row === "number"),
      frequency: frequency(rows.length),
    });
  });
  const missing = Array.from({ length: rowCount }, (_, index) => index + 1).filter((row) => !seen.has(row));
  if (missing.length > 0) {
    errors.push(`Còn ${missing.length} dòng chưa thuộc sản phẩm nào: ${missing.slice(0, 40).join(", ")}${missing.length > 40 ? ", ..." : ""}.`);
  }
  const repeated = [...seen].filter(([, times]) => times > 1).map(([row]) => row);
  if (repeated.length > 0) {
    errors.push(`Các dòng thuộc nhiều sản phẩm: ${repeated.slice(0, 40).join(", ")}. Mỗi dòng chỉ thuộc một sản phẩm.`);
  }
  const standards = drafts.filter((product) => product.is_standard);
  if (standards.length !== 1) {
    errors.push(`Đề xuất phải có đúng một sản phẩm chuẩn, hiện có ${standards.length}.`);
  } else {
    const base = standards[0]!.points;
    const small = drafts.filter((product) => Math.round((product.points / base) * 10) / 10 < 0.1).map((product) => `"${product.task}"`);
    if (small.length > 0) {
      errors.push(`Các sản phẩm có hệ số quy đổi nhỏ hơn 0,1 so với sản phẩm chuẩn: ${small.join(", ")}. Hãy gộp hoặc chấm lại.`);
    }
  }
  if (errors.length > 0) {
    return { errors, content: null };
  }
  const described = new Map<number, string>();
  for (const group of Array.isArray(raw.groups) ? (raw.groups as Record<string, unknown>[]) : []) {
    if (typeof group.level === "number" && typeof group.description === "string" && group.description.trim()) {
      described.set(group.level, group.description.trim().slice(0, 1000));
    }
  }
  const levels = [...new Set(drafts.map((product) => product.level))].sort((a, b) => a - b);
  return {
    errors,
    content: {
      groups: levels.map((level) => ({ level, max_points: GROUP_MAX[level]!, description: described.get(level) ?? null })),
      products: drafts.sort((a, b) => a.level - b.level || a.points - b.points),
      note: typeof raw.note === "string" ? raw.note.trim().slice(0, 2000) : "",
      source_rows: rowCount,
    },
  };
}

export function catalogExecutor(read: Executor, rowCount: number, save: (content: DraftContent) => Promise<number>) {
  let saved: number | null = null;
  const execute: Executor = async (name, args) => {
    if (name === PROPOSAL_TOOL.function.name) {
      const checked = checkProposal(args, rowCount);
      if (!checked.content) {
        return { loi: checked.errors, huong_dan: "Sửa các lỗi trên rồi gọi lại luu_de_xuat_danh_muc với toàn bộ đề xuất." };
      }
      saved = await save(checked.content);
      return { da_luu: true, so_san_pham: checked.content.products.length, huong_dan: "Đề xuất đã được lưu dạng nháp. Trả lời ngắn cho tổ chức cán bộ." };
    }
    if (name === "danh_muc_san_pham") {
      return read(name, args);
    }
    throw new Error(`Khi lập danh mục, agent chỉ được dùng danh_muc_san_pham và ${PROPOSAL_TOOL.function.name}`);
  };
  return { execute, saved: () => saved };
}
