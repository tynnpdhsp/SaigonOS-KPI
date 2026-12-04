// SPDX-License-Identifier: Apache-2.0
import type { Column, Content, TableCell, TDocumentDefinitions } from "pdfmake/interfaces.js";

export type Level = "excellent" | "good" | "pass" | "fail";

export interface DocumentHeader {
  agency: string;
  place: string | null;
  official: { full_name: string; title: string | null; unit: string };
}

export interface Criterion {
  code: string;
  title: string;
  max: number;
  self: number | null;
  confirmed: number | null;
  reason: string | null;
}

export interface MonthlyDocument extends DocumentHeader {
  version: number;
  period: { kind: "month" | "quarter"; number: number; year: number };
  sections: { code: string; title: string; items: Criterion[] }[];
  general_points: number;
  result_points: number;
  total: number;
  strengths: string | null;
  weaknesses: string | null;
  comment: string | null;
  submitted_at: string | null;
  confirmed_at: string | null;
  evaluator: string | null;
  share_with: string[];
  revision: { appeal: number; reason: string; decided_at: string; decided_by: string | null } | null;
}

export interface AnnualDocument extends DocumentHeader {
  version: number;
  year: number;
  periods: {
    kind: "month" | "quarter";
    number: number;
    total: number | null;
    version: number | null;
    absence: "sick" | "maternity" | "unpaid" | "other" | null;
  }[];
  average: number | null;
  months: number | null;
  self_level: Level | null;
  self_at: string | null;
  level: Level;
  handling: string | null;
  decision_number: string;
  decision_date: string;
  rater: string | null;
  share_with: string[];
  appeal: number | null;
}

export const FONT = "Tinos";
export const FONT_FILES = {
  normal: "@expo-google-fonts/tinos/400Regular/Tinos_400Regular.ttf",
  bold: "@expo-google-fonts/tinos/700Bold/Tinos_700Bold.ttf",
  italics: "@expo-google-fonts/tinos/400Regular_Italic/Tinos_400Regular_Italic.ttf",
};
export const FORM_READERS = ["kpi.to-chuc-can-bo", "kpi.lanh-dao"];

const ZONE = "Asia/Ho_Chi_Minh";
const MM = 72 / 25.4;
const LEFT = 205;
const MOTTO = 159;
const DOTS = "................................................................................................................................";

const LEVELS: [Level, string][] = [
  ["excellent", "Hoàn thành xuất sắc nhiệm vụ"],
  ["good", "Hoàn thành tốt nhiệm vụ"],
  ["pass", "Hoàn thành nhiệm vụ"],
  ["fail", "Không hoàn thành nhiệm vụ"],
];

const ABSENCES = { sick: "Nghỉ ốm", maternity: "Nghỉ thai sản", unpaid: "Nghỉ không hưởng lương", other: "Vắng" };

const GRID = {
  hLineWidth: () => 0.6,
  vLineWidth: () => 0.6,
  paddingLeft: () => 4,
  paddingRight: () => 4,
  paddingTop: () => 2,
  paddingBottom: () => 2,
};

function localDate(value: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date(value));
}

function localTime(value: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(value));
}

function shortDate(value: string): string {
  const [year, month, day] = localDate(value).split("-");
  return `${day}/${month}/${year}`;
}

export function dateLine(place: string | null, value: string | null): string {
  const where = place ?? "......";
  if (!value) {
    return `${where}, ngày ..... tháng ..... năm .....`;
  }
  const [year, month, day] = localDate(value).split("-").map(Number) as [number, number, number];
  return `${where}, ngày ${String(day).padStart(2, "0")} tháng ${month <= 2 ? `0${month}` : month} năm ${year}`;
}

export function decimal(value: number | null | undefined, digits: number, fixed = false): string {
  if (value === null || value === undefined) {
    return "";
  }
  return value.toLocaleString("vi-VN", { minimumFractionDigits: fixed ? digits : 0, maximumFractionDigits: digits });
}

function sentence(text: string): string {
  const trimmed = text.trim();
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function sent(label: string, value: string): string {
  return `${label} trên phần mềm\nlúc ${localTime(value)} ngày ${shortDate(value)}`;
}

function periodName(period: MonthlyDocument["period"]): string {
  return `${period.kind === "month" ? "tháng" : "quý"} ${period.number} năm ${period.year}`;
}

function header(form: string, data: DocumentHeader): Content[] {
  return [
    { text: form, bold: true, alignment: "right", margin: [0, 0, 0, 6] },
    {
      table: {
        widths: [LEFT, "*"],
        body: [
          [
            {
              stack: [
                { text: data.agency.toLocaleUpperCase("vi-VN"), bold: true, fontSize: 12 },
                { canvas: [{ type: "line", x1: 0, y1: 3, x2: 60, y2: 3, lineWidth: 0.6 }] },
              ],
              alignment: "center",
            },
            {
              stack: [
                { text: "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", bold: true, fontSize: 12 },
                { text: "Độc lập - Tự do - Hạnh phúc", bold: true },
                { canvas: [{ type: "line", x1: 0, y1: 3, x2: MOTTO, y2: 3, lineWidth: 0.6 }] },
              ],
              alignment: "center",
            },
          ],
        ],
      },
      layout: "noBorders",
      margin: [0, 0, 0, 18],
    },
  ];
}

function person(data: DocumentHeader): Content[] {
  return [
    { text: [{ text: "Họ và tên: " }, { text: data.official.full_name }], margin: [0, 0, 0, 4] },
    { text: [{ text: "Chức vụ, chức danh: " }, { text: data.official.title ?? "" }], margin: [0, 0, 0, 4] },
    { text: [{ text: "Đơn vị công tác: " }, { text: data.official.unit }], margin: [0, 0, 0, 6] },
  ];
}

function heading(text: string): Content {
  return { text, bold: true, margin: [0, 4, 0, 6] };
}

function line(label: string, value: string | null | undefined, extra: Content[] = []): Content {
  const filled = value && value.trim() !== "" ? value.trim() : null;
  return {
    stack: [{ text: [{ text: label }, { text: filled ? ` ${filled}` : ` ${DOTS}` }], alignment: "justify" }, ...extra],
    margin: [0, 0, 0, 4],
  };
}

function signatures(columns: { date: string; role: string; name: string | null; note: string | null }[]): Content {
  const row = (cell: (column: (typeof columns)[number]) => TableCell): TableCell[] => columns.map(cell);
  return {
    stack: [
      {
        table: {
          widths: ["*", "*"],
          body: [
            row((column) => ({ text: column.date, italics: true })),
            row((column) => ({ stack: [{ text: column.role, bold: true }, { text: "(Ký tên, ghi rõ họ tên)", italics: true }] })),
            row((column) => ({ text: column.note ?? "", italics: true, fontSize: 11, margin: [0, 8, 0, 0] })),
            row((column) => ({ text: column.name ?? "", bold: true, margin: [0, 30, 0, 0] })),
          ],
        },
        layout: "noBorders",
        alignment: "center",
      },
    ],
    unbreakable: true,
    margin: [0, 12, 0, 0],
  };
}

function box(checked: boolean): Column {
  return {
    canvas: [
      { type: "rect", x: 0, y: 3, w: 9, h: 9, lineWidth: 0.7 },
      ...(checked
        ? [
            { type: "line" as const, x1: 1.6, y1: 4.6, x2: 7.4, y2: 10.4, lineWidth: 1 },
            { type: "line" as const, x1: 7.4, y1: 4.6, x2: 1.6, y2: 10.4, lineWidth: 1 },
          ]
        : []),
    ],
    width: 15,
  };
}

function choices(selected: Level | null): Content[] {
  return LEVELS.map(([code, name]) => ({ columns: [box(code === selected), { text: name, width: "*" }], margin: [14, 0, 0, 6] }));
}

function page(title: string): Omit<TDocumentDefinitions, "content"> {
  return {
    pageSize: "A4",
    pageMargins: [30 * MM, 20 * MM, 15 * MM, 20 * MM],
    header: (current: number) => (current > 1 ? { text: String(current), alignment: "center", margin: [0, 10 * MM, 0, 0] } : null),
    defaultStyle: { font: FONT, fontSize: 13, lineHeight: 1.08 },
    info: { title, subject: "Nghị định 335/2025/NĐ-CP", creator: "SaigonOS-KPI" },
  };
}

function criteriaTable(data: MonthlyDocument): Content {
  const center = { alignment: "center" as const };
  const body: TableCell[][] = [
    [
      { text: "TT", bold: true, ...center },
      { text: "Tiêu chí chấm điểm", bold: true, ...center },
      { text: "Điểm tối đa", bold: true, ...center },
      { text: "Điểm do cá nhân tự chấm", bold: true, ...center },
    ],
    ["(1)", "(2)", "(3)", "(4)"].map((text) => ({ text, ...center })),
  ];
  let maximum = 0;
  let own = 0;
  for (const section of data.sections) {
    const sectionMax = section.items.reduce((sum, item) => sum + item.max, 0);
    const sectionOwn = section.items.reduce((sum, item) => sum + (item.self ?? 0), 0);
    maximum += sectionMax;
    own += sectionOwn;
    body.push([
      { text: section.code, bold: true, ...center },
      { text: section.title, bold: true, alignment: "justify" },
      { text: decimal(sectionMax, 1), bold: true, ...center },
      { text: decimal(sectionOwn, 1), bold: true, ...center },
    ]);
    for (const item of section.items) {
      body.push([
        { text: item.code, ...center },
        { text: item.title, alignment: "justify" },
        { text: decimal(item.max, 1), ...center },
        { text: decimal(item.self, 1), ...center },
      ]);
    }
  }
  body.push([
    { text: "Tổng cộng", bold: true, colSpan: 2, ...center },
    {},
    { text: decimal(maximum, 1), bold: true, ...center },
    { text: decimal(own, 1), bold: true, ...center },
  ]);
  return { table: { widths: [26, "*", 46, 62], body, dontBreakRows: true }, layout: GRID, margin: [0, 0, 0, 10] };
}

function adjustments(data: MonthlyDocument): Content[] {
  const lines: Content[] = [];
  for (const section of data.sections) {
    for (const item of section.items) {
      if (item.confirmed !== null && item.self !== null && item.confirmed !== item.self) {
        const direction = item.confirmed < item.self ? "xuống" : "lên";
        lines.push({
          text: sentence(`Điều chỉnh điểm mục ${section.code}.${item.code} từ ${decimal(item.self, 1)} ${direction} ${decimal(item.confirmed, 1)}: ${item.reason ?? ""}`),
          alignment: "justify",
          margin: [0, 2, 0, 0],
        });
      }
    }
  }
  if (data.revision) {
    lines.push({
      text: sentence(
        `Kết quả trên được ghi lại khi giải quyết kiến nghị số ${data.revision.appeal} ngày ${shortDate(data.revision.decided_at)}${
          data.revision.decided_by ? ` của ${data.revision.decided_by}` : ""
        }: ${data.revision.reason}`,
      ),
      alignment: "justify",
      margin: [0, 2, 0, 0],
    });
  }
  return lines;
}

export function monthlyForm(data: MonthlyDocument): TDocumentDefinitions {
  const period = periodName(data.period);
  const evaluatorAt = data.revision ? data.revision.decided_at : data.confirmed_at;
  const evaluator = data.revision ? data.revision.decided_by : data.evaluator;
  const content: Content[] = [
    ...header("Mẫu số 01", data),
    { text: "PHIẾU THEO DÕI, ĐÁNH GIÁ CÔNG CHỨC", bold: true, fontSize: 14, alignment: "center" },
    { text: `(Kỳ theo dõi, đánh giá: ${period})`, italics: true, alignment: "center", margin: [0, 0, 0, 14] },
    ...person(data),
    heading("I. KẾT QUẢ THEO DÕI, ĐÁNH GIÁ THEO TIÊU CHÍ CHUNG"),
    criteriaTable(data),
    heading("II. TỔNG HỢP KẾT QUẢ THEO DÕI, ĐÁNH GIÁ CÔNG CHỨC"),
    line("1. Điểm tiêu chí chung:", decimal(data.general_points, 2, true)),
    line("2. Điểm tiêu chí kết quả thực hiện nhiệm vụ:", decimal(data.result_points, 2, true)),
    line("3. Tổng điểm theo dõi, đánh giá công chức:", decimal(data.total, 2, true)),
    line("4. Ưu điểm:", data.strengths),
    line("5. Hạn chế, khuyết điểm:", data.weaknesses),
    line("6. Ý kiến nhận xét của cấp có thẩm quyền theo dõi, đánh giá:", data.comment, adjustments(data)),
    signatures([
      {
        date: dateLine(data.place, data.submitted_at),
        role: "CÔNG CHỨC TỰ ĐÁNH GIÁ",
        name: data.official.full_name,
        note: data.submitted_at ? sent("Đã gửi", data.submitted_at) : null,
      },
      {
        date: dateLine(data.place, evaluatorAt),
        role: "CẤP CÓ THẨM QUYỀN\nTHEO DÕI, ĐÁNH GIÁ",
        name: evaluator,
        note: evaluatorAt ? sent(data.revision ? "Đã giải quyết kiến nghị" : "Đã xác nhận", evaluatorAt) : null,
      },
    ]),
  ];
  return { ...page(`Phiếu theo dõi, đánh giá công chức ${period} - ${data.official.full_name}`), content };
}

function monthNote(item: AnnualDocument["periods"][number] | undefined): string {
  if (!item) {
    return "";
  }
  const notes: string[] = [];
  if (item.kind === "quarter") {
    notes.push(`Kết quả quý ${item.number}`);
  }
  if (item.absence) {
    notes.push(ABSENCES[item.absence]);
  } else if (item.total === null) {
    notes.push("Không có kết quả");
  }
  if ((item.version ?? 1) > 1) {
    notes.push("Sau khi giải quyết kiến nghị");
  }
  return notes.join(". ");
}

export function annualForm(data: AnnualDocument): TDocumentDefinitions {
  const center = { alignment: "center" as const };
  const rows: TableCell[][] = [
    [
      { text: "Tháng", bold: true, ...center },
      { text: "Tổng điểm theo dõi, đánh giá", bold: true, ...center },
      { text: "Ghi chú", bold: true, ...center },
    ],
  ];
  for (let month = 1; month <= 12; month += 1) {
    const item = data.periods.find((entry) => (entry.kind === "month" ? entry.number === month : entry.number * 3 === month));
    rows.push([{ text: String(month), ...center }, { text: decimal(item?.total, 2, true), ...center }, { text: monthNote(item) }]);
  }
  rows.push([
    { text: "Tổng điểm trung bình cả năm", bold: true, ...center },
    { text: decimal(data.average, 2, true), bold: true, ...center },
    { text: data.months ? `Trung bình của ${data.months} tháng` : "" },
  ]);
  const decision = `Theo Quyết định số ${data.decision_number} ngày ${shortDate(data.decision_date)}.${
    data.appeal ? ` Quyết định này thay quyết định trước, sau khi giải quyết kiến nghị số ${data.appeal}.` : ""
  }`;
  const content: Content[] = [
    ...header("Mẫu số 02", data),
    { text: "PHIẾU XẾP LOẠI CHẤT LƯỢNG CÔNG CHỨC", bold: true, fontSize: 14, alignment: "center" },
    { text: `Năm ${data.year}`, bold: true, alignment: "center", margin: [0, 0, 0, 14] },
    ...person(data),
    heading("I. TỔNG HỢP KẾT QUẢ THEO DÕI, ĐÁNH GIÁ"),
    { table: { widths: [124, 164, "*"], body: rows, dontBreakRows: true }, layout: GRID, margin: [0, 0, 0, 10] },
    { stack: [heading("II. CÔNG CHỨC TỰ ĐÁNH GIÁ, XẾP LOẠI CHẤT LƯỢNG"), ...choices(data.self_level)], unbreakable: true },
    {
      stack: [
        heading("III. KẾT QUẢ XẾP LOẠI CHẤT LƯỢNG CỦA CẤP CÓ THẨM QUYỀN CÔNG CHỨC"),
        ...choices(data.level),
        { text: decision, alignment: "justify", margin: [0, 0, 0, 6] },
      ],
      unbreakable: true,
    },
    heading("IV. ĐỀ XUẤT PHƯƠNG ÁN XỬ LÝ"),
    { text: data.handling?.trim() || DOTS, alignment: "justify", margin: [0, 0, 0, 4] },
    signatures([
      {
        date: dateLine(data.place, data.self_at),
        role: "CÔNG CHỨC TỰ XẾP LOẠI",
        name: data.official.full_name,
        note: data.self_at ? sent("Đã gửi", data.self_at) : null,
      },
      { date: dateLine(data.place, data.decision_date), role: "CẤP CÓ THẨM QUYỀN XẾP LOẠI", name: data.rater, note: null },
    ]),
  ];
  return { ...page(`Phiếu xếp loại chất lượng công chức năm ${data.year} - ${data.official.full_name}`), content };
}

export function formFileName(official: number, data: MonthlyDocument | AnnualDocument): string {
  const base =
    "period" in data
      ? `phieu-danh-gia-${data.period.kind === "month" ? "thang" : "quy"}-${data.period.number}-${data.period.year}`
      : `phieu-xep-loai-nam-${data.year}`;
  return `${base}-cong-chuc-${official}${data.version > 1 ? `-ban-${data.version}` : ""}.pdf`;
}
