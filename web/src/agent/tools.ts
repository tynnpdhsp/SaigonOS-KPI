// SPDX-License-Identifier: Apache-2.0
export interface PeriodRow {
  id: number;
  kind: string;
  year: number;
  number: number;
  due_from: string;
  due_to: string;
  status: string;
}

export interface ToolDeps {
  me: number;
  periods: PeriodRow[];
  get(path: string): Promise<unknown>;
}

interface Spec {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export const QUERY_LIMIT = 50;

export const RESOURCES: Readonly<Record<string, readonly string[]>> = Object.freeze({
  assignments: ["id", "period_id", "official_id", "title", "output", "coefficient", "share", "hours", "kind", "quantity", "due_on", "assigned_at", "transferred", "completed_quantity", "completed_on", "approved_at", "rework_count", "delay_excuse", "quality_excuse", "stage", "reviewer_id"],
  assignment_scores: ["id", "period_id", "official_id", "title", "output", "kind", "transferred", "effective_coefficient", "quantity", "due_on", "completed_quantity", "completed_on", "rework_count", "quality_excuse", "assigned", "completed", "late_days", "rate", "on_time", "quality"],
  work_logs: ["assignment_id", "period_id", "official_id", "logged_on", "hours", "content"],
  work_requests: ["id", "period_id", "official_id", "title", "output", "coefficient", "quantity", "due_on", "reason", "status", "decided_at"],
  periods: ["id", "kind", "year", "number", "due_from", "due_to", "status", "closed_at"],
  current_results: ["period_id", "official_id", "unit_id", "role", "a", "b", "c", "d", "dd", "e", "result_points", "general_points", "total", "score_level", "version"],
  general_scores: ["period_id", "official_id", "criterion", "self_score", "confirmed_score", "adjust_reason"],
  general_criteria: ["code", "section", "title", "max_points"],
  catalogs: ["id", "year", "name", "status"],
  catalog_products: ["catalog_id", "level", "task", "output", "points", "coefficient", "is_standard"],
  officials: ["id", "unit_id", "title", "role"],
  units: ["id", "parent_id", "code", "name"],
});

const OPERATORS = new Set(["eq", "neq", "gt", "gte", "lt", "lte", "in", "is", "ilike"]);

const monthArgs = {
  type: "object",
  properties: {
    nam: { type: "integer", description: "Năm, ví dụ 2026" },
    thang: { type: "integer", description: "Tháng từ 1 đến 12" },
  },
  required: ["nam", "thang"],
  additionalProperties: false,
};

export const READ_TOOLS: Spec[] = [
  {
    type: "function",
    function: {
      name: "cac_ky_danh_gia",
      description: "Danh sách các kỳ đánh giá (tháng, quý) với ngày bắt đầu, ngày kết thúc và trạng thái open hoặc closed.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "diem_thang",
      description:
        "Điểm tháng của chính người đang hỏi: điểm tiêu chí chung, tỉ lệ a (khối lượng), b (chất lượng), c (tiến độ), với lãnh đạo có thêm d, dd, e, điểm kết quả và tổng điểm. Kỳ đã khóa thì là kết quả chính thức, kỳ đang mở thì là điểm tạm tính.",
      parameters: monthArgs,
    },
  },
  {
    type: "function",
    function: {
      name: "bang_diem_cong_viec",
      description:
        "Bảng điểm từng công việc trong tháng của chính người đang hỏi: hệ số, số lượng giao và xong, hạn, ngày xong, số ngày trễ, số lần làm lại, điểm giao, điểm xong, điểm đúng hạn, điểm chất lượng.",
      parameters: monthArgs,
    },
  },
  {
    type: "function",
    function: {
      name: "danh_muc_san_pham",
      description: "Danh mục sản phẩm đã được phê duyệt của một năm: nhóm, nhiệm vụ, sản phẩm đầu ra, điểm, hệ số quy đổi và sản phẩm chuẩn.",
      parameters: {
        type: "object",
        properties: { nam: { type: "integer", description: "Năm của danh mục" } },
        required: ["nam"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "truy_van",
      description:
        "Đọc dữ liệu khác của ứng dụng mà người đang hỏi được xem. Chỉ đọc, không ghi. Chọn một bảng, các cột, điều kiện lọc, cách sắp xếp và số dòng tối đa 50. Người được nhắc tới chỉ có mã dạng CC-<số>.",
      parameters: {
        type: "object",
        properties: {
          bang: { type: "string", enum: Object.keys(RESOURCES), description: "Tên bảng" },
          cot: { type: "array", items: { type: "string" }, description: "Các cột cần lấy. Bỏ trống thì lấy mọi cột được phép" },
          loc: {
            type: "array",
            description: "Điều kiện lọc, nối với nhau bằng AND",
            items: {
              type: "object",
              properties: {
                cot: { type: "string" },
                phep: { type: "string", enum: [...OPERATORS] },
                gia_tri: { description: "Giá trị so sánh. Với phép in là một mảng. Với phép is là null, true hoặc false" },
              },
              required: ["cot", "phep", "gia_tri"],
              additionalProperties: false,
            },
          },
          sap_xep: {
            type: "object",
            properties: { cot: { type: "string" }, giam_dan: { type: "boolean" } },
            required: ["cot"],
            additionalProperties: false,
          },
          gioi_han: { type: "integer", minimum: 1, maximum: QUERY_LIMIT },
        },
        required: ["bang"],
        additionalProperties: false,
      },
    },
  },
];

function integer(value: unknown, name: string): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new Error(`Tham số ${name} phải là số nguyên`);
  }
  return value;
}

function month(deps: ToolDeps, args: Record<string, unknown>): PeriodRow {
  const year = integer(args.nam, "nam");
  const number = integer(args.thang, "thang");
  const period = deps.periods.find((item) => item.kind === "month" && item.year === year && item.number === number);
  if (!period) {
    throw new Error(`Chưa có kỳ đánh giá tháng ${number}/${year}`);
  }
  return period;
}

function literal(value: unknown): string {
  if (typeof value === "string" && /^CC-\d+$/.test(value)) {
    return value.slice(3);
  }
  if (value === null || typeof value === "boolean" || typeof value === "number") {
    return String(value);
  }
  if (typeof value === "string") {
    return /[,()"\\]/.test(value) ? `"${value.replace(/["\\]/g, "\\$&")}"` : value;
  }
  throw new Error("Giá trị lọc chỉ được là chữ, số, true, false hoặc null");
}

export function queryPath(args: Record<string, unknown>): string {
  const table = String(args.bang ?? "");
  const allowed = RESOURCES[table];
  if (!allowed) {
    throw new Error(`Không được đọc bảng ${table}`);
  }
  const columns = Array.isArray(args.cot) && args.cot.length > 0 ? args.cot.map(String) : [...allowed];
  const outside = columns.filter((column) => !allowed.includes(column));
  if (outside.length > 0) {
    throw new Error(`Bảng ${table} không cho đọc cột ${outside.join(", ")}`);
  }
  const params: [string, string][] = [["select", columns.join(",")]];
  for (const raw of Array.isArray(args.loc) ? args.loc : []) {
    const filter = (raw ?? {}) as Record<string, unknown>;
    const column = String(filter.cot ?? "");
    const operator = String(filter.phep ?? "");
    if (!allowed.includes(column)) {
      throw new Error(`Bảng ${table} không cho lọc theo cột ${column}`);
    }
    if (!OPERATORS.has(operator)) {
      throw new Error(`Không dùng được phép so sánh ${operator}`);
    }
    let value: string;
    if (operator === "in") {
      if (!Array.isArray(filter.gia_tri) || filter.gia_tri.length === 0 || filter.gia_tri.length > 100) {
        throw new Error("Phép in cần một mảng từ 1 đến 100 giá trị");
      }
      value = `(${filter.gia_tri.map(literal).join(",")})`;
    } else if (operator === "is") {
      if (!(filter.gia_tri === null || typeof filter.gia_tri === "boolean")) {
        throw new Error("Phép is chỉ nhận null, true hoặc false");
      }
      value = String(filter.gia_tri);
    } else {
      value = literal(filter.gia_tri);
    }
    params.push([column, `${operator}.${value}`]);
  }
  const order = args.sap_xep as Record<string, unknown> | undefined;
  if (order) {
    const column = String(order.cot ?? "");
    if (!allowed.includes(column)) {
      throw new Error(`Bảng ${table} không cho sắp xếp theo cột ${column}`);
    }
    params.push(["order", `${column}.${order.giam_dan === true ? "desc" : "asc"}`]);
  }
  const limit = args.gioi_han === undefined ? 20 : integer(args.gioi_han, "gioi_han");
  params.push(["limit", String(Math.min(Math.max(limit, 1), QUERY_LIMIT))]);
  return `${table}?${params.map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join("&")}`;
}

function rows(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
}

export function readExecutor(deps: ToolDeps): (name: string, args: Record<string, unknown>) => Promise<unknown> {
  return async (name, args) => {
    switch (name) {
      case "cac_ky_danh_gia":
        return deps.periods.map((period) => ({
          ky: `${period.kind === "month" ? "Tháng" : "Quý"} ${period.number}/${period.year}`,
          tu_ngay: period.due_from,
          den_ngay: period.due_to,
          trang_thai: period.status,
        }));
      case "diem_thang": {
        const period = month(deps, args);
        const found =
          period.status === "closed"
            ? rows(await deps.get(`current_results?official_id=eq.${deps.me}&period_id=eq.${period.id}`))
            : rows(await deps.get(`rpc/period_scores?period=${period.id}`)).filter((row) => row.official_id === deps.me);
        const score = found[0];
        if (!score) {
          return { ky: `Tháng ${period.number}/${period.year}`, ghi_chu: "Chưa có điểm của tháng này" };
        }
        const pick = ["general_points", "a", "b", "c", "d", "dd", "e", "result_points", "total", "score_level", "absent"];
        return {
          ky: `Tháng ${period.number}/${period.year}`,
          trang_thai_ky: period.status === "closed" ? "đã khóa, điểm chính thức" : "đang mở, điểm tạm tính",
          ...Object.fromEntries(pick.filter((key) => key in score).map((key) => [key, score[key]])),
        };
      }
      case "bang_diem_cong_viec": {
        const period = month(deps, args);
        return rows(
          await deps.get(
            `assignment_scores?official_id=eq.${deps.me}&period_id=eq.${period.id}&order=due_on,id&select=${RESOURCES.assignment_scores!.join(",")}`,
          ),
        );
      }
      case "danh_muc_san_pham": {
        const year = integer(args.nam, "nam");
        const catalog = rows(await deps.get(`catalogs?year=eq.${year}&status=eq.approved&select=id,name`))[0];
        if (!catalog) {
          return { ghi_chu: `Năm ${year} chưa có danh mục được phê duyệt` };
        }
        return {
          danh_muc: catalog.name,
          san_pham: rows(
            await deps.get(`catalog_products?catalog_id=eq.${catalog.id}&select=level,task,output,points,coefficient,is_standard&order=level,id`),
          ).map((product) => ({
            nhom: product.level,
            nhiem_vu: product.task,
            san_pham_dau_ra: product.output,
            diem: product.points,
            he_so: product.coefficient,
            san_pham_chuan: product.is_standard,
          })),
        };
      }
      case "truy_van":
        return rows(await deps.get(queryPath(args)));
      default:
        throw new Error(`Không có công cụ ${name}`);
    }
  };
}
