// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import writeExcelFile, { type SheetData } from "write-excel-file/node";
import { AGENCY, PLACE } from "./data.ts";
import { addDays, type Calendar, fullName, isWorkingDay, person } from "./generate.ts";

type Unit = "VP" | "KHTC" | "QLKH" | "QLCN" | "CDS";
type Signer = "GD" | "PGD-KH" | "PGD-TC" | "CVP";
type Item = [month: number, day: number, unit: Unit, title: string, to: string, signer?: Signer];

interface Group {
  kind: string | null;
  items: Item[];
}

export interface RegisterEntry {
  symbol: string;
  date: string;
  title: string;
  signer: string;
  recipients: string;
  archive: string;
  copies: number;
  sent: string;
  note: string;
}

export const REGISTER_FILE = "so-dang-ky-van-ban-di.xlsx";
export const REGISTER_PATH = fileURLToPath(new URL(`./files/${REGISTER_FILE}`, import.meta.url));
export const REGISTER_FROM = "2025-12-01";
export const REGISTER_TO = "2026-11-30";
export const REGISTER_COLUMNS = [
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
const FIRST_NUMBER = { 2025: 276, 2026: 1 } as Record<number, number>;
const SIGNERS: Record<Signer, string> = { GD: "lqthinh", "PGD-KH": "vtmhanh", "PGD-TC": "vmkhoi", CVP: "pqvinh" };
const UNIT_SIGNER: Record<Unit, Signer> = { VP: "GD", KHTC: "PGD-TC", CDS: "PGD-TC", QLKH: "PGD-KH", QLCN: "PGD-KH" };
const DRAFTERS: Record<Unit, string[]> = {
  VP: ["bmquan", "dtttam", "tvloc"],
  KHTC: ["cnhan", "tqhuy", "ltbtran"],
  QLKH: ["katuan", "tndlinh", "lvsang"],
  QLCN: ["ltpthao", "tbnam", "qtmduyen"],
  CDS: ["hdkhoa", "pttxuan", "ttkvy"],
};
const BO = "Bộ Khoa học và Công nghệ";
const UBND = "UBND tỉnh";
const SO_BAN_NGANH = "Các sở, ban, ngành; UBND các xã, phường";
const NOI_BO = "Các phòng, đơn vị thuộc Sở";
const HOI_DONG = "Thành viên Hội đồng; Tổ chức chủ trì đề tài";
const QUARTERS: Record<number, string> = { 0: "năm 2025", 3: "quý I năm 2026", 6: "6 tháng đầu năm 2026", 9: "9 tháng năm 2026" };

const PROJECTS = {
  lua: "Nghiên cứu chọn tạo giống lúa chịu mặn phù hợp với điều kiện canh tác của tỉnh X",
  duocLieu: "Ứng dụng công nghệ nuôi cấy mô trong nhân giống cây dược liệu",
  nuocMat: "Xây dựng cơ sở dữ liệu tài nguyên nước mặt của tỉnh X",
  nangLuong: "Nghiên cứu giải pháp tiết kiệm năng lượng cho doanh nghiệp chế biến thủy sản",
  nuoiTom: "Đánh giá hiệu quả mô hình nuôi tôm ứng dụng công nghệ cao",
  tuoiTieu: "Nghiên cứu ứng dụng Internet vạn vật trong quản lý tưới tiêu cho cây ăn quả",
  viSinh: "Nghiên cứu sản xuất chế phẩm vi sinh xử lý phụ phẩm nông nghiệp",
  doanhNghiep: "Đánh giá thực trạng và giải pháp phát triển doanh nghiệp khoa học và công nghệ của tỉnh X",
  nguoiCaoTuoi: "Xây dựng mô hình chăm sóc sức khỏe người cao tuổi dựa vào cộng đồng",
};

function months(day: number, unit: Unit, to: string, title: (month: number, year: number, index: number) => string, signer?: Signer): Item[] {
  return Array.from({ length: 12 }, (_, index) => {
    const [year, month] = monthOf(index);
    return [index, day, unit, title(month, year, index), to, signer] as Item;
  });
}

function quarters(day: number, unit: Unit, to: string, title: (period: string) => string, signer?: Signer): Item[] {
  return Object.entries(QUARTERS).map(([index, period]) => [Number(index), day, unit, title(period), to, signer] as Item);
}

function two(value: number): string {
  return String(value).padStart(2, "0");
}

function monthlyReport(month: number, year: number, index: number): string {
  if (index === 0) {
    return "Báo cáo tổng kết công tác năm 2025 và phương hướng, nhiệm vụ năm 2026";
  }
  if (index === 3) {
    return "Báo cáo kết quả thực hiện nhiệm vụ quý I và nhiệm vụ trọng tâm quý II năm 2026";
  }
  if (index === 6) {
    return "Báo cáo sơ kết công tác 6 tháng đầu năm và nhiệm vụ trọng tâm 6 tháng cuối năm 2026";
  }
  if (index === 9) {
    return "Báo cáo kết quả thực hiện nhiệm vụ 9 tháng và nhiệm vụ trọng tâm quý IV năm 2026";
  }
  return `Báo cáo kết quả thực hiện nhiệm vụ tháng ${two(month)} và nhiệm vụ trọng tâm tháng ${two(month + 1)} năm ${year}`;
}

const GROUPS: Group[] = [
  {
    kind: "BC",
    items: [
      ...months(22, "VP", `${UBND}; ${BO}`, monthlyReport),
      ...months(25, "VP", `${UBND}; Trung tâm Phục vụ hành chính công tỉnh`, (month, year) =>
        `Báo cáo tình hình, kết quả giải quyết thủ tục hành chính tháng ${two(month)} năm ${year}`, "PGD-TC"),
      ...months(27, "CDS", UBND, (month, year) => `Báo cáo tình hình vận hành các nền tảng số dùng chung của tỉnh tháng ${two(month)} năm ${year}`),
      ...quarters(15, "VP", "Sở Nội vụ", (period) => `Báo cáo kết quả thực hiện công tác cải cách hành chính ${period}`),
      ...quarters(11, "VP", "Thanh tra tỉnh", (period) => `Báo cáo kết quả công tác phòng, chống tham nhũng, tiêu cực ${period}`),
      ...quarters(23, "CDS", UBND, (period) => `Báo cáo tình hình bảo đảm an toàn thông tin mạng ${period}`),
      [1, 12, "KHTC", "Báo cáo thống kê cơ sở về khoa học và công nghệ năm 2025", BO],
      [1, 16, "VP", "Báo cáo tự đánh giá, chấm điểm Chỉ số cải cách hành chính năm 2025 của Sở", "Sở Nội vụ"],
      [1, 23, "QLCN", "Báo cáo kết quả thực hiện Đề án hỗ trợ hệ sinh thái khởi nghiệp đổi mới sáng tạo của tỉnh đến năm 2025", UBND],
      [2, 17, "KHTC", "Báo cáo nhanh tình hình giải ngân kinh phí sự nghiệp khoa học và công nghệ 02 tháng đầu năm 2026", UBND],
      [3, 17, "CDS", "Báo cáo tự đánh giá chỉ số chuyển đổi số năm 2025 của tỉnh X", `${BO}; ${UBND}`],
      [3, 25, "QLKH", "Báo cáo đánh giá hiệu quả ứng dụng kết quả nhiệm vụ khoa học và công nghệ cấp tỉnh giai đoạn 2021-2025", `${UBND}; ${BO}`],
      [4, 23, "QLCN", "Báo cáo chuyên đề về tình hình đổi mới công nghệ trong doanh nghiệp nhỏ và vừa của tỉnh X", UBND],
      [5, 6, "QLCN", "Báo cáo số liệu về doanh nghiệp khoa học và công nghệ trên địa bàn tỉnh X", BO],
      [6, 24, "CDS", "Báo cáo kết quả thực hiện Kế hoạch chuyển đổi số 6 tháng đầu năm 2026 của Sở", UBND],
      [7, 7, "KHTC", "Báo cáo số liệu thống kê khoa học và công nghệ 6 tháng đầu năm 2026", BO],
      [7, 16, "KHTC", "Báo cáo dự toán ngân sách nhà nước năm 2027 của Sở", "Sở Tài chính"],
      [8, 14, "CDS", "Báo cáo số liệu sử dụng dịch vụ công trực tuyến của tỉnh 7 tháng năm 2026", UBND],
      [8, 20, "CDS", "Báo cáo kết quả triển khai Đề án phát triển đô thị thông minh của tỉnh X", UBND],
      [9, 28, "VP", "Báo cáo kết quả thực hiện quy chế dân chủ ở cơ sở năm 2026", "Sở Nội vụ"],
      [10, 9, "KHTC", "Báo cáo tình hình thực hiện dự toán ngân sách 9 tháng năm 2026", "Sở Tài chính"],
      [11, 6, "QLKH", "Báo cáo số liệu về tổ chức khoa học và công nghệ trên địa bàn tỉnh năm 2026", BO],
      [11, 27, "QLKH", "Báo cáo kết quả tuyển chọn, giao trực tiếp nhiệm vụ khoa học và công nghệ cấp tỉnh năm 2027", UBND],
    ],
  },
  {
    kind: "TB",
    items: [
      ...months(7, "VP", `Ban Giám đốc Sở; ${NOI_BO}`, (month, year) => `Thông báo kết luận của Giám đốc Sở tại cuộc họp giao ban tháng ${two(month)} năm ${year}`, "CVP"),
      [0, 30, "VP", "Thông báo lịch tiếp công dân định kỳ của lãnh đạo Sở năm 2026", `${NOI_BO}; Cổng thông tin điện tử của Sở`, "CVP"],
      [5, 19, "KHTC", "Thông báo xét duyệt quyết toán ngân sách năm 2025 của Trung tâm Ứng dụng tiến bộ khoa học và công nghệ", "Trung tâm Ứng dụng tiến bộ khoa học và công nghệ; Sở Tài chính"],
      [6, 18, "KHTC", "Thông báo xét duyệt quyết toán ngân sách năm 2025 của Trung tâm Công nghệ thông tin và Truyền thông", "Trung tâm Công nghệ thông tin và Truyền thông; Sở Tài chính"],
      [6, 26, "QLCN", "Thông báo kết quả kiểm tra về an toàn bức xạ tại các cơ sở X-quang y tế", "Các cơ sở được kiểm tra; Sở Y tế"],
      [7, 6, "QLKH", "Thông báo tuyển chọn tổ chức, cá nhân chủ trì nhiệm vụ khoa học và công nghệ cấp tỉnh bắt đầu thực hiện năm 2027", "Cổng thông tin điện tử của Sở; Các tổ chức khoa học và công nghệ"],
      [7, 10, "KHTC", "Thông báo xét duyệt quyết toán ngân sách năm 2025 của Trung tâm Kỹ thuật Tiêu chuẩn Đo lường Chất lượng", "Trung tâm Kỹ thuật Tiêu chuẩn Đo lường Chất lượng; Sở Tài chính"],
      [8, 25, "QLCN", "Thông báo kết quả kiểm tra hoạt động của các tổ chức khoa học và công nghệ ngoài công lập", "Các tổ chức được kiểm tra"],
      [10, 28, "QLCN", "Thông báo kết quả kiểm tra đo lường đối với cột đo xăng dầu tại các cửa hàng bán lẻ", "Các cửa hàng được kiểm tra; Sở Công Thương"],
    ],
  },
  {
    kind: "QĐ",
    items: [
      [0, 18, "VP", "Quyết định khen thưởng các tập thể, cá nhân có thành tích xuất sắc trong thực hiện nhiệm vụ năm 2025", "Các tập thể, cá nhân được khen thưởng"],
      [0, 24, "KHTC", "Quyết định ban hành Quy chế chi tiêu nội bộ năm 2026 của Sở", NOI_BO],
      [1, 9, "KHTC", "Quyết định giao dự toán ngân sách nhà nước năm 2026 cho các đơn vị trực thuộc Sở", "Các đơn vị trực thuộc Sở; Sở Tài chính"],
      [1, 20, "QLKH", `Quyết định thành lập Hội đồng đánh giá nghiệm thu đề tài "${PROJECTS.lua}"`, HOI_DONG],
      [1, 22, "VP", "Quyết định nâng bậc lương thường xuyên đối với công chức quý I năm 2026", "Công chức có tên; Sở Nội vụ"],
      [1, 27, "VP", "Quyết định công nhận sáng kiến cấp cơ sở năm 2025", `Các cá nhân có sáng kiến; ${NOI_BO}`],
      [2, 11, "CDS", "Quyết định thành lập Tổ công tác chuyển đổi số của Sở", "Thành viên Tổ công tác"],
      [3, 20, "VP", "Quyết định ban hành Quy chế làm việc của Sở Khoa học và Công nghệ", NOI_BO],
      [3, 24, "QLKH", `Quyết định thành lập Hội đồng đánh giá nghiệm thu đề tài "${PROJECTS.duocLieu}"`, HOI_DONG],
      [4, 7, "QLKH", "Quyết định thành lập Hội đồng tư vấn xác định nhiệm vụ khoa học và công nghệ cấp tỉnh đặt hàng năm 2027 lĩnh vực nông nghiệp", "Thành viên Hội đồng"],
      [4, 8, "QLKH", "Quyết định thành lập Hội đồng tư vấn xác định nhiệm vụ khoa học và công nghệ cấp tỉnh đặt hàng năm 2027 lĩnh vực y dược", "Thành viên Hội đồng"],
      [4, 9, "QLKH", "Quyết định thành lập Hội đồng tư vấn xác định nhiệm vụ khoa học và công nghệ cấp tỉnh đặt hàng năm 2027 lĩnh vực khoa học kỹ thuật và công nghệ", "Thành viên Hội đồng"],
      [4, 10, "VP", "Quyết định nâng bậc lương thường xuyên đối với công chức quý II năm 2026", "Công chức có tên; Sở Nội vụ"],
      [4, 14, "VP", "Quyết định thành lập Ban tổ chức các hoạt động hưởng ứng Ngày Khoa học và Công nghệ Việt Nam năm 2026", "Thành viên Ban tổ chức"],
      [4, 16, "QLCN", "Quyết định thành lập Đoàn kiểm tra hoạt động khoa học và công nghệ năm 2026", "Thành viên Đoàn kiểm tra"],
      [4, 21, "VP", "Quyết định cử bà Lưu Thị Phương Thảo tham gia khóa bồi dưỡng kiến thức quản lý nhà nước ngạch chuyên viên chính", "Bà Lưu Thị Phương Thảo; Sở Nội vụ"],
      [5, 21, "VP", "Quyết định khen thưởng các tập thể, cá nhân có thành tích trong tổ chức Ngày Khoa học và Công nghệ Việt Nam năm 2026", "Các tập thể, cá nhân được khen thưởng"],
      [5, 26, "QLKH", `Quyết định thành lập Hội đồng đánh giá nghiệm thu đề tài "${PROJECTS.nuocMat}"`, HOI_DONG],
      [6, 23, "VP", "Quyết định cử công chức tham gia lớp bồi dưỡng kỹ năng chuyển đổi số năm 2026", "Công chức có tên"],
      [7, 9, "VP", "Quyết định nâng bậc lương thường xuyên đối với công chức quý III năm 2026", "Công chức có tên; Sở Nội vụ"],
      [7, 14, "QLKH", `Quyết định thành lập Hội đồng tư vấn tuyển chọn tổ chức, cá nhân chủ trì đề tài "${PROJECTS.tuoiTieu}"`, "Thành viên Hội đồng"],
      [7, 15, "QLKH", `Quyết định thành lập Hội đồng tư vấn tuyển chọn tổ chức, cá nhân chủ trì đề tài "${PROJECTS.viSinh}"`, "Thành viên Hội đồng"],
      [7, 28, "KHTC", "Quyết định phê duyệt kế hoạch lựa chọn nhà thầu gói thầu mua sắm thiết bị kiểm định phương tiện đo năm 2026", "Trung tâm Kỹ thuật Tiêu chuẩn Đo lường Chất lượng; Sở Tài chính"],
      [8, 5, "QLKH", `Quyết định thành lập Hội đồng tư vấn tuyển chọn tổ chức, cá nhân chủ trì đề tài "${PROJECTS.doanhNghiep}"`, "Thành viên Hội đồng"],
      [8, 6, "QLKH", `Quyết định thành lập Hội đồng tư vấn tuyển chọn tổ chức, cá nhân chủ trì đề tài "${PROJECTS.nguoiCaoTuoi}"`, "Thành viên Hội đồng"],
      [9, 15, "QLKH", `Quyết định thành lập Hội đồng đánh giá nghiệm thu đề tài "${PROJECTS.nangLuong}"`, HOI_DONG],
      [9, 24, "KHTC", "Quyết định phê duyệt kinh phí thực hiện các đề tài khoa học và công nghệ cấp tỉnh được tuyển chọn năm 2026", "Các tổ chức chủ trì nhiệm vụ; Sở Tài chính"],
      [10, 8, "VP", "Quyết định nâng bậc lương thường xuyên đối với công chức quý IV năm 2026", "Công chức có tên; Sở Nội vụ"],
      [10, 13, "VP", "Quyết định nâng bậc lương trước thời hạn đối với ông Kiều Anh Tuấn do lập thành tích xuất sắc trong thực hiện nhiệm vụ", "Ông Kiều Anh Tuấn; Sở Nội vụ"],
      [10, 20, "KHTC", "Quyết định điều chỉnh dự toán ngân sách nhà nước năm 2026 của các đơn vị trực thuộc Sở", "Các đơn vị trực thuộc Sở; Sở Tài chính"],
      [11, 10, "QLKH", `Quyết định thành lập Hội đồng đánh giá nghiệm thu đề tài "${PROJECTS.nuoiTom}"`, HOI_DONG],
    ],
  },
  {
    kind: "KH",
    items: [
      [0, 10, "VP", "Kế hoạch công tác năm 2026 của Sở Khoa học và Công nghệ", NOI_BO],
      [0, 22, "VP", "Kế hoạch cải cách hành chính năm 2026 của Sở", NOI_BO],
      [1, 15, "VP", "Kế hoạch triển khai đánh giá, xếp loại chất lượng công chức theo Nghị định số 335/2025/NĐ-CP", "Các phòng thuộc Sở"],
      [1, 19, "CDS", "Kế hoạch chuyển đổi số năm 2026 của Sở", NOI_BO],
      [2, 4, "VP", "Kế hoạch đào tạo, bồi dưỡng công chức năm 2026", "Các phòng thuộc Sở; Sở Nội vụ"],
      [2, 10, "QLCN", "Kế hoạch kiểm tra hoạt động khoa học và công nghệ năm 2026", `${UBND}; Các tổ chức được kiểm tra`],
      [3, 6, "CDS", "Kế hoạch tập huấn kỹ năng số cho công chức cấp xã năm 2026", "UBND các xã, phường"],
      [4, 3, "VP", "Kế hoạch tổ chức các hoạt động hưởng ứng Ngày Khoa học và Công nghệ Việt Nam năm 2026", NOI_BO],
      [8, 3, "QLCN", "Kế hoạch tổ chức Ngày hội khởi nghiệp đổi mới sáng tạo tỉnh X năm 2026", `${UBND}; Các sở, ban, ngành`],
      [10, 5, "VP", "Kế hoạch xây dựng danh mục sản phẩm, công việc của Sở năm 2027", "Các phòng thuộc Sở"],
    ],
  },
  {
    kind: "TTr",
    items: [
      [0, 19, "CDS", "Tờ trình đề nghị ban hành Kế hoạch chuyển đổi số năm 2026 của tỉnh X", UBND, "GD"],
      [1, 13, "VP", "Tờ trình đề nghị Chủ tịch Ủy ban nhân dân tỉnh tặng Bằng khen cho các tập thể, cá nhân có thành tích xuất sắc năm 2025", UBND],
      [6, 11, "QLKH", "Tờ trình đề nghị phê duyệt danh mục nhiệm vụ khoa học và công nghệ cấp tỉnh đặt hàng năm 2027", UBND, "GD"],
      [6, 29, "QLKH", "Tờ trình dự thảo Quyết định ban hành Quy định quản lý nhiệm vụ khoa học và công nghệ của tỉnh X", UBND, "GD"],
      [7, 21, "KHTC", "Tờ trình về dự toán ngân sách sự nghiệp khoa học và công nghệ năm 2027", UBND, "GD"],
      [10, 22, "CDS", "Tờ trình dự thảo Quyết định ban hành Quy định về chuyển đổi số trong cơ quan nhà nước của tỉnh X", UBND, "GD"],
      [10, 27, "VP", "Tờ trình đề nghị Chủ tịch Ủy ban nhân dân tỉnh tặng Bằng khen cho bà Hà Thị Ngọc Bích, Phó Trưởng phòng Quản lý khoa học", UBND],
    ],
  },
  {
    kind: "HD",
    items: [
      [2, 24, "QLKH", "Hướng dẫn đề xuất đặt hàng nhiệm vụ khoa học và công nghệ cấp tỉnh năm 2027", `${SO_BAN_NGANH}; Các tổ chức khoa học và công nghệ`],
      [3, 12, "CDS", "Hướng dẫn sử dụng chữ ký số trên thiết bị di động cho cơ quan, đơn vị", SO_BAN_NGANH],
      [6, 8, "KHTC", "Hướng dẫn xây dựng kế hoạch và dự toán ngân sách khoa học và công nghệ năm 2027", "Các sở, ban, ngành; Các đơn vị trực thuộc Sở"],
      [7, 13, "CDS", "Hướng dẫn kết nối, chia sẻ dữ liệu với nền tảng tích hợp, chia sẻ dữ liệu của tỉnh", SO_BAN_NGANH],
      [9, 9, "CDS", "Hướng dẫn đánh giá mức độ chuyển đổi số của cơ quan, đơn vị năm 2026", SO_BAN_NGANH],
    ],
  },
  {
    kind: "GM",
    items: [
      [0, 26, "VP", "Giấy mời dự Hội nghị tổng kết công tác năm 2025 và triển khai nhiệm vụ năm 2026", "Đại biểu theo danh sách", "CVP"],
      [1, 26, "QLKH", `Giấy mời họp Hội đồng đánh giá nghiệm thu đề tài "${PROJECTS.lua}"`, HOI_DONG, "CVP"],
      [3, 4, "CDS", "Giấy mời họp Tổ công tác chuyển đổi số của Sở", "Thành viên Tổ công tác", "CVP"],
      [3, 30, "QLKH", `Giấy mời họp Hội đồng đánh giá nghiệm thu đề tài "${PROJECTS.duocLieu}"`, HOI_DONG, "CVP"],
      [4, 13, "QLKH", "Giấy mời họp Hội đồng tư vấn xác định nhiệm vụ khoa học và công nghệ cấp tỉnh lĩnh vực nông nghiệp", "Thành viên Hội đồng", "CVP"],
      [4, 14, "QLKH", "Giấy mời họp Hội đồng tư vấn xác định nhiệm vụ khoa học và công nghệ cấp tỉnh lĩnh vực y dược", "Thành viên Hội đồng", "CVP"],
      [4, 15, "QLKH", "Giấy mời họp Hội đồng tư vấn xác định nhiệm vụ khoa học và công nghệ cấp tỉnh lĩnh vực khoa học kỹ thuật và công nghệ", "Thành viên Hội đồng", "CVP"],
      [4, 20, "CDS", "Giấy mời dự lớp tập huấn kỹ năng số cho công chức cấp xã", "UBND các xã, phường", "CVP"],
      [5, 11, "VP", "Giấy mời dự Lễ kỷ niệm Ngày Khoa học và Công nghệ Việt Nam 18/5/2026", "Đại biểu theo danh sách", "CVP"],
      [5, 20, "QLKH", "Giấy mời dự Hội thảo góp ý dự thảo Quy định quản lý nhiệm vụ khoa học và công nghệ của tỉnh X", `Các sở, ban, ngành; Các tổ chức khoa học và công nghệ`, "CVP"],
      [6, 2, "QLKH", `Giấy mời họp Hội đồng đánh giá nghiệm thu đề tài "${PROJECTS.nuocMat}"`, HOI_DONG, "CVP"],
      [6, 6, "CDS", "Giấy mời họp Tổ công tác chuyển đổi số của Sở", "Thành viên Tổ công tác", "CVP"],
      [6, 15, "QLCN", "Giấy mời dự Hội thảo giải pháp phát triển thị trường khoa học và công nghệ của tỉnh X", "Đại biểu theo danh sách", "CVP"],
      [7, 20, "QLKH", `Giấy mời họp Hội đồng tư vấn tuyển chọn tổ chức, cá nhân chủ trì đề tài "${PROJECTS.tuoiTieu}"`, "Thành viên Hội đồng; Tổ chức, cá nhân đăng ký", "CVP"],
      [7, 21, "QLKH", `Giấy mời họp Hội đồng tư vấn tuyển chọn tổ chức, cá nhân chủ trì đề tài "${PROJECTS.viSinh}"`, "Thành viên Hội đồng; Tổ chức, cá nhân đăng ký", "CVP"],
      [8, 11, "QLKH", `Giấy mời họp Hội đồng tư vấn tuyển chọn tổ chức, cá nhân chủ trì đề tài "${PROJECTS.doanhNghiep}"`, "Thành viên Hội đồng; Tổ chức, cá nhân đăng ký", "CVP"],
      [8, 12, "QLKH", `Giấy mời họp Hội đồng tư vấn tuyển chọn tổ chức, cá nhân chủ trì đề tài "${PROJECTS.nguoiCaoTuoi}"`, "Thành viên Hội đồng; Tổ chức, cá nhân đăng ký", "CVP"],
      [9, 5, "CDS", "Giấy mời họp Tổ công tác chuyển đổi số của Sở", "Thành viên Tổ công tác", "CVP"],
      [9, 21, "QLKH", `Giấy mời họp Hội đồng đánh giá nghiệm thu đề tài "${PROJECTS.nangLuong}"`, HOI_DONG, "CVP"],
      [10, 14, "CDS", "Giấy mời dự Hội thảo ứng dụng trí tuệ nhân tạo trong cơ quan nhà nước tỉnh X", SO_BAN_NGANH, "CVP"],
      [10, 26, "QLCN", "Giấy mời dự Ngày hội khởi nghiệp đổi mới sáng tạo tỉnh X năm 2026", "Đại biểu theo danh sách", "CVP"],
      [11, 16, "QLKH", `Giấy mời họp Hội đồng đánh giá nghiệm thu đề tài "${PROJECTS.nuoiTom}"`, HOI_DONG, "CVP"],
    ],
  },
  {
    kind: "GGT",
    items: [
      [3, 10, "KHTC", "Giấy giới thiệu bà Châu Ngọc Hân đến làm việc với Kho bạc Nhà nước khu vực về thủ tục chi ngân sách", "Kho bạc Nhà nước khu vực", "CVP"],
      [5, 12, "QLCN", "Giấy giới thiệu Đoàn kiểm tra hoạt động khoa học và công nghệ đến làm việc tại các tổ chức khoa học và công nghệ", "Các tổ chức được kiểm tra", "CVP"],
      [7, 8, "KHTC", "Giấy giới thiệu ông Đặng Hữu Nghĩa đến làm việc với Sở Tài chính về dự toán ngân sách năm 2027", "Sở Tài chính", "CVP"],
      [9, 14, "CDS", "Giấy giới thiệu bà Trần Thị Khánh Vy đến làm việc tại Trung tâm dữ liệu của tỉnh", "Trung tâm dữ liệu của tỉnh", "CVP"],
      [10, 19, "QLCN", "Giấy giới thiệu Đoàn kiểm tra đo lường đến làm việc tại các cửa hàng bán lẻ xăng dầu", "Các cửa hàng được kiểm tra", "CVP"],
    ],
  },
  {
    kind: null,
    items: [
      ...(
        [
          [0, 5, "QLKH", "dự thảo Nghị định quy định chi tiết một số điều của Luật Khoa học, công nghệ và đổi mới sáng tạo", BO],
          [0, 16, "VP", "dự thảo Quyết định của Ủy ban nhân dân tỉnh về phân cấp quản lý công chức", "Sở Nội vụ"],
          [0, 23, "QLCN", "dự thảo Thông tư quy định về nhãn hàng hóa đối với sản phẩm điện tử", BO],
          [1, 7, "QLKH", "dự thảo Thông tư hướng dẫn quản lý nhiệm vụ khoa học và công nghệ cấp quốc gia", BO],
          [1, 21, "KHTC", "dự thảo Nghị định về cơ chế tài chính thực hiện nhiệm vụ khoa học và công nghệ", BO],
          [2, 5, "VP", "dự thảo Quyết định của Ủy ban nhân dân tỉnh quy định chức năng, nhiệm vụ của Sở Nông nghiệp và Môi trường", "Sở Nội vụ"],
          [2, 12, "QLCN", "dự thảo Nghị quyết của Hội đồng nhân dân tỉnh về chính sách hỗ trợ doanh nghiệp đổi mới công nghệ", "Sở Công Thương"],
          [2, 25, "QLCN", "dự thảo Thông tư quy định về đo lường đối với phương tiện đo nhóm 2", BO],
          [3, 2, "VP", "dự thảo Nghị định quy định về vị trí việc làm công chức", "Bộ Nội vụ"],
          [3, 3, "CDS", "dự thảo Thông tư hướng dẫn đánh giá mức độ chuyển đổi số của cơ quan nhà nước", BO],
          [3, 19, "CDS", "dự thảo Quyết định của Ủy ban nhân dân tỉnh ban hành Quy chế quản lý, vận hành Trung tâm dữ liệu của tỉnh", "Văn phòng UBND tỉnh"],
          [4, 2, "KHTC", "dự thảo Nghị định quy định về quỹ phát triển khoa học và công nghệ của địa phương", BO],
          [4, 22, "KHTC", "dự thảo Nghị quyết của Hội đồng nhân dân tỉnh quy định mức chi cho công tác chuyển đổi số", "Sở Tài chính"],
          [5, 7, "QLCN", "dự thảo Thông tư quy định về chuyển giao công nghệ", BO],
          [5, 14, "VP", "dự thảo Kế hoạch phát triển nguồn nhân lực của tỉnh giai đoạn 2026-2030", "Sở Nội vụ"],
          [5, 28, "VP", "dự thảo Quy chế làm việc của Ủy ban nhân dân tỉnh nhiệm kỳ 2026-2031", "Văn phòng UBND tỉnh"],
          [6, 3, "QLCN", "dự thảo Thông tư hướng dẫn về an toàn bức xạ trong y tế", BO],
          [6, 22, "CDS", "dự thảo Thông tư quy định kỹ thuật về kết nối, chia sẻ dữ liệu", BO],
          [7, 2, "QLKH", "dự thảo Nghị định quy định về khuyến khích doanh nghiệp đầu tư cho khoa học và công nghệ", BO],
          [7, 24, "VP", "dự thảo Đề án sắp xếp các đơn vị sự nghiệp công lập của tỉnh", "Sở Nội vụ"],
          [7, 28, "CDS", "dự thảo Nghị định quy định về bảo đảm an toàn hệ thống thông tin theo cấp độ", BO],
          [8, 7, "QLCN", "dự thảo Quy chế phối hợp quản lý an toàn thực phẩm trên địa bàn tỉnh", "Sở Y tế"],
          [8, 18, "KHTC", "dự thảo Quyết định của Ủy ban nhân dân tỉnh về giá dịch vụ sự nghiệp công sử dụng ngân sách nhà nước", "Sở Tài chính"],
          [9, 3, "QLCN", "dự thảo Thông tư hướng dẫn xác định doanh nghiệp khoa học và công nghệ", BO],
          [9, 25, "KHTC", "dự thảo Nghị quyết của Hội đồng nhân dân tỉnh về dự toán ngân sách địa phương năm 2027", "Sở Tài chính"],
          [9, 30, "QLKH", "dự thảo Nghị định quy định về cơ chế thử nghiệm có kiểm soát đối với công nghệ mới", BO],
          [10, 6, "CDS", "dự thảo Thông tư quy định về chất lượng dịch vụ viễn thông", BO],
          [10, 16, "QLKH", "dự thảo Thông tư quy định tiêu chí đánh giá tổ chức khoa học và công nghệ", BO],
          [11, 4, "VP", "dự thảo Quyết định của Ủy ban nhân dân tỉnh ban hành Quy chế thi đua, khen thưởng", "Sở Nội vụ"],
          [11, 12, "KHTC", "dự thảo Kế hoạch đầu tư công trung hạn giai đoạn 2026-2030 của tỉnh", "Sở Tài chính"],
          [11, 19, "QLCN", "dự thảo Thông tư quy định về quản lý chất lượng sản phẩm, hàng hóa nhóm 2", BO],
          [11, 26, "CDS", "dự thảo Thông tư quy định về chữ ký số chuyên dùng công vụ", BO],
        ] as Item[]
      ).map(([month, day, unit, topic, to]) => [month, day, unit, `Công văn V/v tham gia ý kiến đối với ${topic}`, to] as Item),
      [4, 28, "QLKH", "Công văn V/v lấy ý kiến góp ý dự thảo Quyết định ban hành Quy định quản lý nhiệm vụ khoa học và công nghệ của tỉnh X", SO_BAN_NGANH],
      [6, 9, "QLKH", "Công văn V/v đề nghị thẩm định dự thảo Quyết định ban hành Quy định quản lý nhiệm vụ khoa học và công nghệ của tỉnh X", "Sở Tư pháp"],
      [8, 26, "CDS", "Công văn V/v lấy ý kiến góp ý dự thảo Quyết định ban hành Quy định về chuyển đổi số trong cơ quan nhà nước của tỉnh X", SO_BAN_NGANH],
      [9, 22, "CDS", "Công văn V/v đề nghị thẩm định dự thảo Quyết định ban hành Quy định về chuyển đổi số trong cơ quan nhà nước của tỉnh X", "Sở Tư pháp"],
      [0, 9, "QLCN", "Công văn V/v trả lời kiến nghị của ông Trần Văn Bình về thủ tục chuyển giao công nghệ", "Ông Trần Văn Bình"],
      [1, 14, "QLCN", "Công văn V/v trả lời đơn của bà Nguyễn Thị Hoa về việc kiểm tra cân tại chợ dân sinh", "Bà Nguyễn Thị Hoa"],
      [1, 28, "VP", "Công văn V/v trả lời ý kiến, kiến nghị của cử tri gửi đến kỳ họp cuối năm 2025 của Hội đồng nhân dân tỉnh", "Văn phòng Đoàn ĐBQH và HĐND tỉnh"],
      [2, 18, "QLCN", "Công văn V/v trả lời kiến nghị của doanh nghiệp về hồ sơ đề nghị hỗ trợ đổi mới công nghệ", "Doanh nghiệp có kiến nghị"],
      [3, 11, "CDS", "Công văn V/v trả lời phản ánh của người dân trên Cổng thông tin điện tử của tỉnh về chất lượng dịch vụ Internet tại khu dân cư mới", "Cổng thông tin điện tử của tỉnh"],
      [4, 6, "CDS", "Công văn V/v trả lời phản ánh của người dân về việc nộp hồ sơ trực tuyến trên Cổng dịch vụ công của tỉnh", "Cổng thông tin điện tử của tỉnh"],
      [4, 27, "QLKH", "Công văn V/v trả lời kiến nghị của trường đại học về đặt hàng nhiệm vụ khoa học và công nghệ", "Trường đại học có kiến nghị"],
      [5, 13, "QLKH", "Công văn V/v trả lời kiến nghị của ông Lê Văn Hùng về việc công nhận kết quả nghiên cứu", "Ông Lê Văn Hùng"],
      [6, 10, "QLKH", "Công văn V/v trả lời kiến nghị của Hội Nông dân tỉnh về hỗ trợ ứng dụng tiến bộ kỹ thuật trong sản xuất", "Hội Nông dân tỉnh"],
      [7, 9, "QLKH", "Công văn V/v trả lời kiến nghị của doanh nghiệp về thủ tục đăng ký nhiệm vụ khoa học và công nghệ", "Doanh nghiệp có kiến nghị"],
      [7, 17, "CDS", "Công văn V/v trả lời đơn của bà Phạm Thị Lan về trạm thu phát sóng điện thoại di động gần khu dân cư", "Bà Phạm Thị Lan"],
      [7, 30, "QLCN", "Công văn V/v trả lời kiến nghị của doanh nghiệp về chứng nhận hợp quy sản phẩm", "Doanh nghiệp có kiến nghị"],
      [8, 21, "VP", "Công văn V/v trả lời ý kiến, kiến nghị của cử tri gửi đến kỳ họp giữa năm 2026 của Hội đồng nhân dân tỉnh", "Văn phòng Đoàn ĐBQH và HĐND tỉnh"],
      [9, 10, "CDS", "Công văn V/v trả lời kiến nghị của Hiệp hội Doanh nghiệp tỉnh về chính sách hỗ trợ chuyển đổi số", "Hiệp hội Doanh nghiệp tỉnh"],
      [9, 18, "QLCN", "Công văn V/v trả lời phản ánh của người dân về đo lường tại cửa hàng bán lẻ xăng dầu", "Cổng thông tin điện tử của tỉnh"],
      [10, 12, "QLCN", "Công văn V/v trả lời kiến nghị của ông Võ Thanh Sơn về đăng ký bảo hộ nhãn hiệu", "Ông Võ Thanh Sơn"],
      [10, 23, "QLKH", "Công văn V/v trả lời phản ánh trên Cổng thông tin điện tử của tỉnh về thời gian thẩm định kinh phí nhiệm vụ khoa học và công nghệ", "Cổng thông tin điện tử của tỉnh"],
      [10, 29, "QLKH", "Công văn V/v trả lời kiến nghị của ông Lê Văn Hùng về việc cung cấp hồ sơ đề tài", "Ông Lê Văn Hùng"],
      [11, 9, "QLCN", "Công văn V/v trả lời kiến nghị của doanh nghiệp về thủ tục cấp giấy phép tiến hành công việc bức xạ", "Doanh nghiệp có kiến nghị"],
      [11, 20, "CDS", "Công văn V/v trả lời kiến nghị của bà Dương Thị Kim Liên về việc cấp tài khoản dịch vụ công trực tuyến", "Bà Dương Thị Kim Liên"],
      [2, 26, "QLKH", "Công văn V/v đề xuất hướng xử lý đơn kiến nghị của ông Đỗ Văn An về quyền tác giả của kết quả đề tài nghiên cứu", UBND],
      [5, 25, "QLCN", "Công văn V/v báo cáo kết quả xác minh nội dung phản ánh về chất lượng hàng đóng gói sẵn", UBND],
      [8, 13, "KHTC", "Công văn V/v đề xuất hướng xử lý đơn kiến nghị của tổ chức chủ trì đề tài về kinh phí được cấp", UBND],
      [10, 2, "CDS", "Công văn V/v báo cáo kết quả giải quyết đơn phản ánh của bà Trương Thị Mai về trạm thu phát sóng", UBND],
      [11, 13, "VP", "Công văn V/v chuyển đơn của ông Huỳnh Văn Tâm đến cơ quan có thẩm quyền giải quyết", "Sở Nông nghiệp và Môi trường; Ông Huỳnh Văn Tâm"],
      [1, 6, "CDS", "Công văn V/v cử công chức tham gia Tổ công tác liên ngành về chuyển đổi số của tỉnh", "Văn phòng UBND tỉnh"],
      [2, 2, "VP", "Công văn V/v cử ông Nguyễn Hoàng Phúc tham gia Ban biên tập Cổng thông tin điện tử của tỉnh", "Văn phòng UBND tỉnh"],
      [3, 9, "QLCN", "Công văn V/v cử đại diện tham gia Đoàn kiểm tra liên ngành về an toàn thực phẩm", "Sở Y tế"],
      [4, 9, "QLKH", "Công văn V/v cử công chức tham dự lớp tập huấn nghiệp vụ quản lý nhiệm vụ khoa học và công nghệ", BO],
      [5, 4, "KHTC", "Công văn V/v cử bà Mai Thị Thu Thảo tham gia Tổ thẩm định dự toán của tỉnh", "Sở Tài chính"],
      [6, 16, "VP", "Công văn V/v cử đại diện tham gia Tổ giúp việc Ban Chỉ đạo phát triển khoa học, công nghệ, đổi mới sáng tạo và chuyển đổi số của tỉnh", "Văn phòng UBND tỉnh"],
      [7, 3, "CDS", "Công văn V/v cử công chức tham gia diễn tập ứng cứu sự cố an toàn thông tin mạng", UBND],
      [8, 4, "QLCN", "Công văn V/v cử ông Thái Bảo Nam tham gia Đoàn kiểm tra liên ngành về đo lường, chất lượng", "Sở Công Thương"],
      [9, 7, "QLCN", "Công văn V/v cử công chức tham dự Hội nghị tập huấn về sở hữu trí tuệ", BO],
      [10, 7, "QLCN", "Công văn V/v cử đại diện tham gia Hội đồng xét chọn sản phẩm công nghiệp nông thôn tiêu biểu", "Sở Công Thương"],
      [11, 3, "CDS", "Công văn V/v cử công chức hỗ trợ kỹ thuật kỳ họp cuối năm của Hội đồng nhân dân tỉnh", "Văn phòng Đoàn ĐBQH và HĐND tỉnh"],
      [1, 8, "KHTC", "Công văn V/v đôn đốc báo cáo thống kê cơ sở về khoa học và công nghệ năm 2025", "Các sở, ban, ngành; Các tổ chức khoa học và công nghệ"],
      [3, 13, "CDS", "Công văn V/v đôn đốc thực hiện các nhiệm vụ chuyển đổi số năm 2026", SO_BAN_NGANH],
      [4, 15, "QLKH", "Công văn V/v đôn đốc nộp báo cáo định kỳ của các đề tài khoa học và công nghệ cấp tỉnh", "Các tổ chức chủ trì nhiệm vụ"],
      [5, 15, "KHTC", "Công văn V/v đôn đốc báo cáo quyết toán kinh phí nhiệm vụ khoa học và công nghệ năm 2025", "Các tổ chức chủ trì nhiệm vụ"],
      [6, 12, "QLKH", "Công văn V/v đôn đốc hoàn thiện hồ sơ nghiệm thu các đề tài đã hết thời gian thực hiện", "Các tổ chức chủ trì nhiệm vụ"],
      [7, 22, "CDS", "Công văn V/v đôn đốc cập nhật dữ liệu lên Hệ thống thông tin báo cáo của tỉnh", SO_BAN_NGANH],
      [9, 16, "QLCN", "Công văn V/v đôn đốc thực hiện kết luận kiểm tra về an toàn bức xạ", "Các cơ sở X-quang y tế được kiểm tra"],
      [10, 15, "CDS", "Công văn V/v đôn đốc triển khai chữ ký số cho công chức cấp xã", "UBND các xã, phường"],
      [0, 4, "KHTC", "Công văn V/v cung cấp số liệu phục vụ xây dựng Báo cáo kinh tế - xã hội năm 2025 của tỉnh", "Sở Tài chính"],
      [2, 9, "QLCN", "Công văn V/v cung cấp số liệu về sở hữu công nghiệp của tỉnh năm 2025", BO],
      [3, 23, "QLKH", "Công văn V/v cung cấp thông tin về kết quả ứng dụng đề tài khoa học và công nghệ cấp tỉnh", BO],
      [4, 10, "VP", "Công văn V/v cung cấp thông tin phục vụ xây dựng Báo cáo chỉ số năng lực cạnh tranh cấp tỉnh", "Sở Tài chính"],
      [5, 18, "CDS", "Công văn V/v cung cấp số liệu về hạ tầng viễn thông phục vụ điều chỉnh quy hoạch tỉnh", "Sở Tài chính"],
      [6, 5, "KHTC", "Công văn V/v cung cấp số liệu phục vụ Báo cáo kinh tế - xã hội 6 tháng đầu năm 2026 của tỉnh", "Sở Tài chính"],
      [8, 10, "CDS", "Công văn V/v cung cấp số liệu về tình hình sử dụng dịch vụ công trực tuyến", "Văn phòng UBND tỉnh"],
      [9, 4, "KHTC", "Công văn V/v cung cấp số liệu phục vụ Báo cáo kinh tế - xã hội 9 tháng năm 2026 của tỉnh", "Sở Tài chính"],
      [11, 5, "KHTC", "Công văn V/v cung cấp số liệu phục vụ xây dựng Báo cáo kinh tế - xã hội năm 2026 của tỉnh", "Sở Tài chính"],
      [3, 5, "VP", "Công văn V/v giải trình, bổ sung tài liệu kiểm chứng Chỉ số cải cách hành chính năm 2025", "Sở Nội vụ"],
      [8, 12, "KHTC", "Công văn V/v giải trình dự toán chi sự nghiệp khoa học và công nghệ năm 2027", "Sở Tài chính"],
      [2, 16, "QLCN", "Công văn V/v góp ý về công nghệ của dự án nhà máy chế biến nông sản tại khu công nghiệp của tỉnh", "Ban Quản lý các khu công nghiệp tỉnh"],
      [4, 17, "QLCN", "Công văn V/v góp ý về công nghệ của dự án nhà máy sản xuất bao bì giấy", "Sở Tài chính"],
      [6, 19, "QLCN", "Công văn V/v góp ý về công nghệ của dự án nhà máy chế biến thức ăn thủy sản", "Ban Quản lý các khu công nghiệp tỉnh"],
      [8, 19, "QLCN", "Công văn V/v góp ý về công nghệ của dự án nhà máy sản xuất linh kiện điện tử", "Ban Quản lý các khu công nghiệp tỉnh"],
      [10, 21, "QLCN", "Công văn V/v góp ý về công nghệ của dự án nhà máy xử lý chất thải rắn sinh hoạt", "Sở Tài chính"],
      [1, 29, "CDS", "Công văn V/v triển khai nền tảng họp trực tuyến dùng chung của tỉnh", SO_BAN_NGANH],
      [2, 23, "CDS", "Công văn V/v hướng dẫn cập nhật dữ liệu lên Kho dữ liệu dùng chung của tỉnh", SO_BAN_NGANH],
      [3, 20, "CDS", "Công văn V/v triển khai hệ thống thư điện tử công vụ cho cấp xã", "UBND các xã, phường"],
      [5, 12, "CDS", "Công văn V/v hướng dẫn bảo đảm an toàn thông tin cho cổng thông tin điện tử của cơ quan, đơn vị", SO_BAN_NGANH],
      [6, 23, "CDS", "Công văn V/v thông báo lịch bảo trì Trung tâm dữ liệu của tỉnh", SO_BAN_NGANH],
      [8, 17, "CDS", "Công văn V/v hướng dẫn kích hoạt tài khoản định danh điện tử cho cán bộ, công chức", SO_BAN_NGANH],
      [10, 13, "CDS", "Công văn V/v triển khai trợ lý ảo hỗ trợ giải quyết thủ tục hành chính", SO_BAN_NGANH],
      [11, 17, "CDS", "Công văn V/v rà soát, cập nhật danh mục cơ sở dữ liệu của tỉnh", SO_BAN_NGANH],
      [1, 30, "QLKH", `Công văn V/v gia hạn thời gian thực hiện đề tài "${PROJECTS.nuocMat}"`, "Tổ chức chủ trì đề tài"],
      [3, 27, "QLKH", `Công văn V/v điều chỉnh nội dung, kinh phí đề tài "${PROJECTS.nuoiTom}"`, "Tổ chức chủ trì đề tài"],
      [5, 27, "QLKH", `Công văn V/v gia hạn thời gian thực hiện đề tài "${PROJECTS.nangLuong}"`, "Tổ chức chủ trì đề tài"],
      [6, 25, "QLKH", "Công văn V/v đăng ký kết quả thực hiện nhiệm vụ khoa học và công nghệ cấp tỉnh", BO],
      [9, 29, "QLKH", "Công văn V/v thông báo kết quả tuyển chọn tổ chức, cá nhân chủ trì nhiệm vụ khoa học và công nghệ cấp tỉnh năm 2027", "Các tổ chức, cá nhân tham gia tuyển chọn"],
      [11, 11, "QLKH", "Công văn V/v đăng ký kết quả thực hiện nhiệm vụ khoa học và công nghệ cấp tỉnh", BO],
      [2, 3, "KHTC", "Công văn V/v thông báo kinh phí đợt 1 năm 2026 cho các nhiệm vụ khoa học và công nghệ chuyển tiếp", "Các tổ chức chủ trì nhiệm vụ"],
      [4, 24, "KHTC", "Công văn V/v báo cáo tình hình giải ngân vốn đầu tư công quý I năm 2026", "Sở Tài chính"],
      [7, 23, "KHTC", "Công văn V/v báo cáo tình hình giải ngân vốn đầu tư công 6 tháng đầu năm 2026", "Sở Tài chính"],
      [9, 11, "KHTC", "Công văn V/v đề nghị bổ sung kinh phí thực hiện nhiệm vụ chuyển đổi số năm 2026", "Sở Tài chính"],
      [10, 26, "KHTC", "Công văn V/v báo cáo tình hình giải ngân vốn đầu tư công 9 tháng năm 2026", "Sở Tài chính"],
      [1, 5, "VP", "Công văn V/v tổ chức Hội nghị cán bộ, công chức năm 2026", NOI_BO],
      [2, 4, "VP", "Công văn V/v thực hiện nghỉ Tết Nguyên đán Bính Ngọ năm 2026", NOI_BO],
      [2, 6, "VP", "Công văn V/v đăng ký thi đua năm 2026", "Sở Nội vụ"],
      [3, 26, "VP", "Công văn V/v thực hiện các quy định về văn hóa công sở", NOI_BO],
      [4, 13, "VP", "Công văn V/v rà soát, cập nhật dữ liệu công chức theo Nghị định số 27/2026/NĐ-CP", NOI_BO],
      [5, 5, "VP", "Công văn V/v đăng ký lịch làm việc của lãnh đạo Sở với Thường trực Ủy ban nhân dân tỉnh", "Văn phòng UBND tỉnh"],
      [8, 24, "VP", "Công văn V/v đề nghị chuyển hồ sơ bảo hiểm xã hội của ông Đinh Gia Bảo", "Bảo hiểm xã hội tỉnh"],
      [9, 8, "VP", "Công văn V/v rà soát vị trí việc làm và biên chế công chức năm 2027", "Sở Nội vụ"],
      [10, 16, "VP", "Công văn V/v đăng ký nhu cầu đào tạo, bồi dưỡng công chức năm 2027", "Sở Nội vụ"],
      [11, 25, "VP", "Công văn V/v hướng dẫn đánh giá, xếp loại chất lượng công chức năm 2026", "Các phòng thuộc Sở"],
      [1, 26, "QLCN", "Công văn V/v hướng dẫn áp dụng hệ thống quản lý chất lượng theo tiêu chuẩn quốc gia TCVN ISO 9001:2015", SO_BAN_NGANH],
      [3, 16, "QLCN", "Công văn V/v hỗ trợ doanh nghiệp đăng ký bảo hộ nhãn hiệu cho sản phẩm OCOP", "Sở Nông nghiệp và Môi trường; UBND các xã, phường"],
      [4, 7, "QLCN", "Công văn V/v tăng cường kiểm tra đo lường, chất lượng xăng dầu", "Sở Công Thương; UBND các xã, phường"],
      [6, 30, "QLCN", "Công văn V/v thông báo danh sách doanh nghiệp được hỗ trợ đổi mới công nghệ năm 2026", "Các doanh nghiệp có tên"],
      [8, 27, "QLCN", "Công văn V/v kiểm định phương tiện đo nhóm 2 trên địa bàn tỉnh", "Các cơ sở sử dụng phương tiện đo"],
      [9, 2, "QLCN", "Công văn V/v triển khai Hội thi Sáng tạo kỹ thuật tỉnh X năm 2026", "Các sở, ban, ngành; Các doanh nghiệp"],
      [11, 24, "QLCN", "Công văn V/v hướng dẫn khai báo cơ sở sử dụng thiết bị X-quang chẩn đoán trong y tế", "Sở Y tế; Các cơ sở y tế"],
    ],
  },
];

function monthOf(index: number): [number, number] {
  return index === 0 ? [2025, 12] : [2026, index];
}

export function registerCalendar(): Calendar {
  const sql = readFileSync(new URL("../../database/0003_config.sql", import.meta.url), "utf8");
  return new Map([...sql.matchAll(/\('(\d{4}-\d{2}-\d{2})', '(holiday|workday)'/g)].map((match) => [match[1]!, match[2] as "holiday" | "workday"]));
}

function dayOf(calendar: Calendar, index: number, preferred: number): string {
  const [year, month] = monthOf(index);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const start = `${year}-${two(month)}-${two(Math.min(preferred, last))}`;
  for (const step of [1, -1]) {
    let day = start;
    while (!isWorkingDay(day, calendar)) {
      day = addDays(day, step);
    }
    if (day.slice(0, 7) === start.slice(0, 7)) {
      return day;
    }
  }
  throw new Error(`Tháng ${month}/${year} không có ngày làm việc`);
}

function shown(day: string): string {
  return `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;
}

export function registerEntries(calendar: Calendar = registerCalendar()): RegisterEntry[] {
  const drafted = new Map<Unit, number>();
  const dated = GROUPS.flatMap((group) =>
    group.items.map(([index, preferred, unit, title, to, signer]) => ({ kind: group.kind, day: dayOf(calendar, index, preferred), unit, title, to, signer })),
  ).sort((a, b) => a.day.localeCompare(b.day));
  const next = { ...FIRST_NUMBER };
  return dated.map((item) => {
    const year = Number(item.day.slice(0, 4));
    const number = two(next[year]!);
    next[year] = next[year]! + 1;
    const turn = drafted.get(item.unit) ?? 0;
    drafted.set(item.unit, turn + 1);
    const drafters = DRAFTERS[item.unit];
    const signer = item.signer ?? (item.kind === "GM" || item.kind === "GGT" ? "CVP" : UNIT_SIGNER[item.unit]);
    return {
      symbol: item.kind ? `${number}/${item.kind}-${AGENCY}` : `${number}/${AGENCY}-${item.unit}`,
      date: shown(item.day),
      title: item.title,
      signer: fullName(person(SIGNERS[signer])),
      recipients: item.to,
      archive: `VT, ${item.unit} (${fullName(person(drafters[turn % drafters.length]!))})`,
      copies: item.to.split(";").length + 2,
      sent: shown(item.day),
      note: item.kind === "TTr" ? "Kèm dự thảo và hồ sơ" : "",
    };
  });
}

export function registerSheet(entries: RegisterEntry[]): SheetData {
  const title = (value: string, extra: Record<string, unknown> = {}) => [
    { value, columnSpan: REGISTER_COLUMNS.length, align: "center" as const, ...extra },
    ...Array.from({ length: REGISTER_COLUMNS.length - 1 }, () => null),
  ];
  const head = { fontWeight: "bold" as const, align: "center" as const, alignVertical: "center" as const, wrap: true, borderStyle: "thin" };
  const cell = (value: string | number) => ({ value, wrap: true, alignVertical: "top" as const, borderStyle: "thin" });
  return [
    title(`UBND TỈNH ${PLACE}`),
    title("SỞ KHOA HỌC VÀ CÔNG NGHỆ", { fontWeight: "bold" }),
    [],
    title("SỔ ĐĂNG KÝ VĂN BẢN ĐI", { fontWeight: "bold", fontSize: 14 }),
    title(`Từ ngày ${shown(REGISTER_FROM)} đến ngày ${shown(REGISTER_TO)}`),
    [],
    REGISTER_COLUMNS.map((value) => ({ value, ...head })),
    REGISTER_COLUMNS.map((_, index) => ({ value: `(${index + 1})`, align: "center" as const, borderStyle: "thin" })),
    ...entries.map((entry) =>
      [entry.symbol, entry.date, entry.title, entry.signer, entry.recipients, entry.archive, entry.copies, entry.sent, "", entry.note].map(cell),
    ),
  ] as SheetData;
}

if (import.meta.main) {
  const entries = registerEntries();
  await writeExcelFile(
    registerSheet(entries),
    { sheet: "Sổ văn bản đi", columns: [16, 12, 60, 20, 32, 30, 8, 12, 10, 18].map((width) => ({ width })) },
    { fontFamily: "Times New Roman", fontSize: 12 },
  ).toFile(REGISTER_PATH);
  console.log(`Đã ghi ${entries.length} văn bản vào ${REGISTER_PATH}`);
}
