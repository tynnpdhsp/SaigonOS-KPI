// SPDX-License-Identifier: Apache-2.0
export type Profile = "excellent" | "good" | "fair";
export type Rank = "head" | "deputy" | "staff";

export interface Unit {
  code: string;
  name: string;
  parent?: string;
}

export interface Position {
  code: string;
  name: string;
  peerGroup: string;
}

export interface Work {
  product: string;
  min?: number;
  max?: number;
  chance?: number;
  share?: number;
}

export interface Account {
  username: string;
  family: string;
  given: string;
  unit: string;
  title: string;
  roles: string[];
  startedOn: string;
}

export interface Person extends Account {
  position: string;
  rank: Rank;
  profile: Profile;
  work: Work[];
}

export interface Product {
  key: string;
  level: number;
  task: string;
  detail: string;
  output: string;
  points: number;
  standard?: boolean;
  titles: string[];
}

export interface ExtraWork {
  key: string;
  basis: "outside" | "hours";
  output: string;
  coefficient?: number;
  hours?: [number, number];
  titles: string[];
}

export const AGENCY = "SKHCN";
export const PLACE = "X";

export const ANNUAL = {
  decided: ["SKHCN-VP", "SKHCN-KHTC"],
  proposed: ["SKHCN-QLKH"],
  minutes: [
    ["SKHCN-VP", "bien-ban-xep-loai-van-phong"],
    ["SKHCN-KHTC", "bien-ban-xep-loai-ke-hoach-tai-chinh"],
    ["SKHCN-QLKH", "bien-ban-xep-loai-quan-ly-khoa-hoc"],
  ] as [string, string][],
  withoutForm: ["ltpthao", "pttxuan", "lthnhung"],
  goodInstead: ["tndlinh"],
  decision: "125/QĐ-SKHCN",
};
export const EMAIL_DOMAIN = "example.com";
export const STANDARD_HOURS = 2;

export const UNITS: Unit[] = [
  { code: "SKHCN", name: "Sở Khoa học và Công nghệ tỉnh X" },
  { code: "SKHCN-VP", name: "Văn phòng Sở", parent: "SKHCN" },
  { code: "SKHCN-KHTC", name: "Phòng Kế hoạch - Tài chính", parent: "SKHCN" },
  { code: "SKHCN-QLKH", name: "Phòng Quản lý khoa học", parent: "SKHCN" },
  { code: "SKHCN-QLCN", name: "Phòng Quản lý công nghệ và đổi mới sáng tạo", parent: "SKHCN" },
  { code: "SKHCN-CDS", name: "Phòng Chuyển đổi số", parent: "SKHCN" },
];

export const MANAGING_BODY: Unit = { code: "UBND", name: "Ủy ban nhân dân tỉnh X" };

export const SUPERIOR: Account = {
  username: "hmdat", family: "Hoàng Minh", given: "Đạt", unit: "UBND", title: "Chủ tịch",
  roles: ["kpi.cap-tren"], startedOn: "2021-06-01",
};

export const POSITIONS: Position[] = [
  { code: "GD", name: "Giám đốc Sở", peerGroup: "lanh-dao-so" },
  { code: "PGD", name: "Phó Giám đốc Sở", peerGroup: "lanh-dao-so" },
  { code: "TP", name: "Trưởng phòng và tương đương", peerGroup: "lanh-dao-phong" },
  { code: "PTP", name: "Phó Trưởng phòng và tương đương", peerGroup: "lanh-dao-phong" },
  { code: "CV-TCCB", name: "Chuyên viên về tổ chức cán bộ", peerGroup: "chuyen-mon" },
  { code: "CV-TH", name: "Chuyên viên tổng hợp", peerGroup: "chuyen-mon" },
  { code: "CV-TDKT", name: "Chuyên viên về thi đua, khen thưởng", peerGroup: "chuyen-mon" },
  { code: "VT", name: "Văn thư viên", peerGroup: "chuyen-mon" },
  { code: "CV-KH", name: "Chuyên viên về kế hoạch, đầu tư", peerGroup: "chuyen-mon" },
  { code: "CV-TC", name: "Chuyên viên về tài chính", peerGroup: "chuyen-mon" },
  { code: "KTV", name: "Kế toán viên", peerGroup: "chuyen-mon" },
  { code: "CV-KHCN", name: "Chuyên viên quản lý khoa học và công nghệ", peerGroup: "chuyen-mon" },
  { code: "CV-CDS", name: "Chuyên viên về chuyển đổi số", peerGroup: "chuyen-mon" },
];

const STAFF = ["kpi.cong-chuc"];
const HEAD = ["kpi.cong-chuc", "kpi.truong-phong"];
const LEADER = ["kpi.cong-chuc", "kpi.lanh-dao"];
const PERSONNEL = ["kpi.cong-chuc", "kpi.to-chuc-can-bo"];

export const PEOPLE: Person[] = [
  {
    username: "lqthinh", family: "Lê Quang", given: "Thịnh", unit: "SKHCN", position: "GD", title: "Giám đốc",
    rank: "head", roles: LEADER, startedOn: "2012-03-01", profile: "good",
    work: [
      { product: "phat-bieu", chance: 0.7 },
      { product: "bao-cao-chuyen-mon", min: 1, max: 2 },
      { product: "gop-y-vbqppl", chance: 0.6 },
      { product: "dai-hoi-tinh", chance: 0.3, share: 0.25 },
      { product: "don-thu", chance: 0.4 },
    ],
  },
  {
    username: "vtmhanh", family: "Vũ Thị Minh", given: "Hạnh", unit: "SKHCN", position: "PGD", title: "Phó Giám đốc",
    rank: "deputy", roles: LEADER, startedOn: "2014-07-01", profile: "good",
    work: [
      { product: "bao-cao-chuyen-mon", min: 1, max: 2 },
      { product: "nckh", chance: 0.4, share: 0.2 },
      { product: "gop-y-vbqppl", min: 1, max: 2, chance: 0.7 },
      { product: "tra-loi-kien-nghi", chance: 0.5 },
      { product: "phat-bieu", chance: 0.4 },
    ],
  },
  {
    username: "vmkhoi", family: "Võ Minh", given: "Khôi", unit: "SKHCN", position: "PGD", title: "Phó Giám đốc",
    rank: "deputy", roles: LEADER, startedOn: "2016-01-01", profile: "good",
    work: [
      { product: "bao-cao-chuyen-mon", min: 1, max: 2 },
      { product: "du-toan", chance: 0.3, share: 0.2 },
      { product: "quyet-toan", chance: 0.4 },
      { product: "gop-y-vbqppl", chance: 0.6 },
      { product: "phat-bieu", chance: 0.4 },
    ],
  },
  {
    username: "pqvinh", family: "Phan Quốc", given: "Vinh", unit: "SKHCN-VP", position: "TP", title: "Chánh Văn phòng",
    rank: "head", roles: HEAD, startedOn: "2013-09-01", profile: "excellent",
    work: [
      { product: "bao-cao-chuyen-mon", min: 1, max: 2 },
      { product: "cham-diem-cchc", chance: 0.4 },
      { product: "hau-can", min: 2, max: 4 },
      { product: "van-ban", min: 4, max: 8 },
      { product: "dai-hoi-don-vi", chance: 0.3, share: 0.25 },
    ],
  },
  {
    username: "ntlanh", family: "Ngô Thị Lan", given: "Anh", unit: "SKHCN-VP", position: "PTP", title: "Phó Chánh Văn phòng",
    rank: "deputy", roles: STAFF, startedOn: "2015-04-01", profile: "good",
    work: [
      { product: "van-ban", min: 6, max: 10 },
      { product: "hau-can", min: 2, max: 4 },
      { product: "tham-dinh-tdkt", min: 4, max: 10, chance: 0.5 },
      { product: "bao-cao-so-lieu", chance: 0.6 },
    ],
  },
  {
    username: "dtttam", family: "Đỗ Thị Thanh", given: "Tâm", unit: "SKHCN-VP", position: "CV-TCCB", title: "Chuyên viên chính",
    rank: "staff", roles: PERSONNEL, startedOn: "2016-08-01", profile: "good",
    work: [
      { product: "van-ban", min: 6, max: 12 },
      { product: "bao-cao-so-lieu", min: 1, max: 2 },
      { product: "tham-dinh-tdkt", min: 2, max: 6, chance: 0.4 },
      { product: "ra-soat-du-lieu", chance: 0.5 },
    ],
  },
  {
    username: "bmquan", family: "Bùi Minh", given: "Quân", unit: "SKHCN-VP", position: "CV-TH", title: "Chuyên viên",
    rank: "staff", roles: STAFF, startedOn: "2018-03-01", profile: "excellent",
    work: [
      { product: "bao-cao-chuyen-mon", min: 2, max: 3 },
      { product: "cham-diem-cchc", chance: 0.5 },
      { product: "bao-cao-so-lieu", min: 1, max: 2 },
      { product: "hau-can", min: 1, max: 3 },
      { product: "phat-bieu", chance: 0.4 },
    ],
  },
  {
    username: "ltkoanh", family: "Lý Thị Kim", given: "Oanh", unit: "SKHCN-VP", position: "VT", title: "Văn thư viên",
    rank: "staff", roles: STAFF, startedOn: "2017-06-01", profile: "good",
    work: [
      { product: "phat-hanh", min: 120, max: 220 },
      { product: "luu-tru", min: 4, max: 10 },
      { product: "van-ban", min: 2, max: 5 },
    ],
  },
  {
    username: "tvloc", family: "Trịnh Văn", given: "Lộc", unit: "SKHCN-VP", position: "CV-TDKT", title: "Chuyên viên",
    rank: "staff", roles: STAFF, startedOn: "2019-02-01", profile: "good",
    work: [
      { product: "tham-dinh-tdkt", min: 8, max: 25 },
      { product: "van-ban", min: 3, max: 6 },
      { product: "hau-can", min: 1, max: 2 },
      { product: "tiep-cong-dan", chance: 0.3 },
    ],
  },
  {
    username: "dhnghia", family: "Đặng Hữu", given: "Nghĩa", unit: "SKHCN-KHTC", position: "TP", title: "Trưởng phòng",
    rank: "head", roles: HEAD, startedOn: "2011-10-01", profile: "good",
    work: [
      { product: "du-toan", chance: 0.35, share: 0.3 },
      { product: "quyet-toan", min: 1, max: 2 },
      { product: "bao-cao-chuyen-mon" },
      { product: "bao-cao-so-lieu" },
      { product: "gop-y-vbqppl", chance: 0.4 },
    ],
  },
  {
    username: "mttthao", family: "Mai Thị Thu", given: "Thảo", unit: "SKHCN-KHTC", position: "PTP", title: "Phó Trưởng phòng",
    rank: "deputy", roles: STAFF, startedOn: "2014-05-01", profile: "good",
    work: [
      { product: "quyet-toan", min: 1, max: 3 },
      { product: "bao-cao-so-lieu", min: 1, max: 2 },
      { product: "van-ban", min: 3, max: 6 },
      { product: "du-toan", chance: 0.3, share: 0.3 },
    ],
  },
  {
    username: "cnhan", family: "Châu Ngọc", given: "Hân", unit: "SKHCN-KHTC", position: "CV-KH", title: "Chuyên viên",
    rank: "staff", roles: STAFF, startedOn: "2020-07-01", profile: "good",
    work: [
      { product: "bao-cao-so-lieu", min: 1, max: 3 },
      { product: "van-ban", min: 4, max: 8 },
      { product: "quyet-toan", chance: 0.5 },
      { product: "bao-cao-chuyen-mon", chance: 0.5 },
    ],
  },
  {
    username: "tqhuy", family: "Tạ Quang", given: "Huy", unit: "SKHCN-KHTC", position: "CV-TC", title: "Chuyên viên",
    rank: "staff", roles: STAFF, startedOn: "2017-11-01", profile: "excellent",
    work: [
      { product: "quyet-toan", min: 1, max: 3 },
      { product: "bao-cao-so-lieu", min: 1, max: 2 },
      { product: "van-ban", min: 3, max: 6 },
      { product: "du-toan", chance: 0.3, share: 0.4 },
    ],
  },
  {
    username: "ltbtran", family: "Lâm Thị Bảo", given: "Trân", unit: "SKHCN-KHTC", position: "KTV", title: "Kế toán viên",
    rank: "staff", roles: STAFF, startedOn: "2019-09-01", profile: "good",
    work: [
      { product: "van-ban", min: 4, max: 8 },
      { product: "bao-cao-so-lieu", min: 1, max: 2 },
      { product: "quyet-toan", chance: 0.5 },
      { product: "luu-tru", min: 2, max: 4 },
    ],
  },
  {
    username: "dtlong", family: "Dương Thành", given: "Long", unit: "SKHCN-QLKH", position: "TP", title: "Trưởng phòng",
    rank: "head", roles: HEAD, startedOn: "2012-08-01", profile: "excellent",
    work: [
      { product: "nckh", chance: 0.5, share: 0.25 },
      { product: "gop-y-vbqppl", min: 1, max: 2 },
      { product: "bao-cao-chuyen-mon" },
      { product: "tra-loi-kien-nghi", min: 1, max: 2, chance: 0.6 },
    ],
  },
  {
    username: "htnbich", family: "Hà Thị Ngọc", given: "Bích", unit: "SKHCN-QLKH", position: "PTP", title: "Phó Trưởng phòng",
    rank: "deputy", roles: STAFF, startedOn: "2015-10-01", profile: "good",
    work: [
      { product: "tra-loi-kien-nghi", min: 1, max: 3 },
      { product: "bao-cao-chuyen-mon", min: 1, max: 2 },
      { product: "gop-y-vbqppl", chance: 0.6 },
      { product: "van-ban", min: 3, max: 6 },
      { product: "lay-y-kien", chance: 0.3 },
    ],
  },
  {
    username: "katuan", family: "Kiều Anh", given: "Tuấn", unit: "SKHCN-QLKH", position: "CV-KHCN", title: "Chuyên viên chính",
    rank: "staff", roles: STAFF, startedOn: "2016-03-01", profile: "excellent",
    work: [
      { product: "nckh", chance: 0.5, share: 0.3 },
      { product: "bao-cao-so-lieu", min: 1, max: 2 },
      { product: "tra-loi-kien-nghi", min: 1, max: 2 },
      { product: "van-ban", min: 3, max: 6 },
    ],
  },
  {
    username: "tndlinh", family: "Tôn Nữ Diệu", given: "Linh", unit: "SKHCN-QLKH", position: "CV-KHCN", title: "Chuyên viên",
    rank: "staff", roles: STAFF, startedOn: "2019-05-01", profile: "excellent",
    work: [
      { product: "tra-loi-kien-nghi", min: 2, max: 4 },
      { product: "bao-cao-chuyen-mon", min: 1, max: 2 },
      { product: "van-ban", min: 3, max: 6 },
    ],
  },
  {
    username: "lvsang", family: "La Văn", given: "Sang", unit: "SKHCN-QLKH", position: "CV-KHCN", title: "Chuyên viên",
    rank: "staff", roles: STAFF, startedOn: "2021-01-01", profile: "fair",
    work: [
      { product: "bao-cao-so-lieu", min: 1, max: 2 },
      { product: "van-ban", min: 3, max: 6 },
      { product: "tra-loi-kien-nghi", chance: 0.6 },
      { product: "lay-y-kien", chance: 0.3 },
    ],
  },
  {
    username: "cmtri", family: "Cao Minh", given: "Trí", unit: "SKHCN-QLCN", position: "TP", title: "Trưởng phòng",
    rank: "head", roles: HEAD, startedOn: "2013-04-01", profile: "good",
    work: [
      { product: "du-thao-vbqppl", chance: 0.5, share: 0.25 },
      { product: "gop-y-vbqppl", min: 1, max: 2 },
      { product: "bao-cao-chuyen-mon" },
      { product: "don-thu", chance: 0.4 },
    ],
  },
  {
    username: "ltpthao", family: "Lưu Thị Phương", given: "Thảo", unit: "SKHCN-QLCN", position: "CV-KHCN", title: "Chuyên viên",
    rank: "staff", roles: STAFF, startedOn: "2018-09-01", profile: "good",
    work: [
      { product: "lay-y-kien", chance: 0.5 },
      { product: "gop-y-vbqppl", min: 1, max: 2 },
      { product: "bao-cao-chuyen-mon", min: 1, max: 2 },
      { product: "van-ban", min: 3, max: 6 },
      { product: "khao-sat-cong-nghe", chance: 0.25 },
    ],
  },
  {
    username: "tbnam", family: "Thái Bảo", given: "Nam", unit: "SKHCN-QLCN", position: "CV-KHCN", title: "Chuyên viên",
    rank: "staff", roles: STAFF, startedOn: "2020-02-01", profile: "good",
    work: [
      { product: "don-thu", min: 1, max: 2 },
      { product: "tra-loi-kien-nghi", min: 1, max: 2 },
      { product: "van-ban", min: 3, max: 6 },
      { product: "bao-cao-so-lieu", chance: 0.5 },
    ],
  },
  {
    username: "qtmduyen", family: "Quách Thị Mỹ", given: "Duyên", unit: "SKHCN-QLCN", position: "CV-KHCN", title: "Chuyên viên",
    rank: "staff", roles: STAFF, startedOn: "2019-12-01", profile: "good",
    work: [
      { product: "bao-cao-chuyen-mon", min: 1, max: 2 },
      { product: "van-ban", min: 4, max: 8 },
      { product: "tra-loi-kien-nghi", min: 1, max: 2 },
    ],
  },
  {
    username: "ovtai", family: "Ông Văn", given: "Tài", unit: "SKHCN-QLCN", position: "CV-KHCN", title: "Chuyên viên",
    rank: "staff", roles: STAFF, startedOn: "2022-04-01", profile: "fair",
    work: [
      { product: "van-ban", min: 3, max: 6 },
      { product: "bao-cao-so-lieu", min: 1, max: 2 },
      { product: "tra-loi-kien-nghi" },
      { product: "don-thu", chance: 0.3 },
    ],
  },
  {
    username: "nhphuc", family: "Nguyễn Hoàng", given: "Phúc", unit: "SKHCN-CDS", position: "TP", title: "Trưởng phòng",
    rank: "head", roles: HEAD, startedOn: "2014-02-01", profile: "good",
    work: [
      { product: "bao-cao-chuyen-mon", min: 1, max: 2 },
      { product: "gop-y-vbqppl", chance: 0.6 },
      { product: "du-thao-vbqppl", chance: 0.3, share: 0.25 },
      { product: "bao-cao-so-lieu" },
    ],
  },
  {
    username: "ttkvy", family: "Trần Thị Khánh", given: "Vy", unit: "SKHCN-CDS", position: "PTP", title: "Phó Trưởng phòng",
    rank: "deputy", roles: STAFF, startedOn: "2017-03-01", profile: "good",
    work: [
      { product: "bao-cao-so-lieu", min: 1, max: 2 },
      { product: "bao-cao-chuyen-mon" },
      { product: "an-toan-thong-tin", chance: 0.4 },
      { product: "van-ban", min: 3, max: 6 },
    ],
  },
  {
    username: "hdkhoa", family: "Hồ Đăng", given: "Khoa", unit: "SKHCN-CDS", position: "CV-CDS", title: "Chuyên viên",
    rank: "staff", roles: STAFF, startedOn: "2020-10-01", profile: "excellent",
    work: [
      { product: "an-toan-thong-tin", chance: 0.5 },
      { product: "bao-cao-so-lieu", min: 1, max: 2 },
      { product: "ho-tro-truc-tuyen", chance: 0.6 },
      { product: "van-ban", min: 3, max: 6 },
    ],
  },
  {
    username: "pttxuan", family: "Phùng Thị Thanh", given: "Xuân", unit: "SKHCN-CDS", position: "CV-CDS", title: "Chuyên viên",
    rank: "staff", roles: STAFF, startedOn: "2021-06-01", profile: "good",
    work: [
      { product: "bao-cao-chuyen-mon", min: 1, max: 2 },
      { product: "van-ban", min: 4, max: 8 },
      { product: "tra-loi-kien-nghi", min: 1, max: 2 },
      { product: "ho-tro-truc-tuyen", chance: 0.4 },
    ],
  },
  {
    username: "dgbao", family: "Đinh Gia", given: "Bảo", unit: "SKHCN-CDS", position: "CV-CDS", title: "Chuyên viên",
    rank: "staff", roles: STAFF, startedOn: "", profile: "good",
    work: [
      { product: "van-ban", min: 3, max: 6 },
      { product: "bao-cao-so-lieu" },
      { product: "ho-tro-truc-tuyen", chance: 0.5 },
    ],
  },
  {
    username: "lthnhung", family: "Lại Thị Hồng", given: "Nhung", unit: "SKHCN-CDS", position: "CV-CDS", title: "Chuyên viên",
    rank: "staff", roles: STAFF, startedOn: "2018-12-01", profile: "good",
    work: [
      { product: "bao-cao-chuyen-mon", min: 1, max: 2 },
      { product: "van-ban", min: 3, max: 6 },
      { product: "ra-soat-du-lieu", chance: 0.3 },
      { product: "bao-cao-so-lieu", chance: 0.5 },
    ],
  },
];

export const SUPERVISION: [string, string[]][] = [
  ["vtmhanh", ["dtlong", "cmtri"]],
  ["vmkhoi", ["dhnghia", "nhphuc"]],
  ["ntlanh", ["ltkoanh", "tvloc"]],
  ["mttthao", ["cnhan", "ltbtran"]],
  ["htnbich", ["katuan", "lvsang"]],
  ["ttkvy", ["hdkhoa", "dgbao"]],
];

export const GROUPS: [number, number, string][] = [
  [1, 100, "Công việc đơn giản, thường xuyên lặp lại, có biểu mẫu hướng dẫn, hoặc công việc bổ trợ, phục vụ"],
  [2, 200, "Công việc chuyên môn thường xuyên, đã có quy định, quy trình hướng dẫn"],
  [3, 300, "Công việc nghiên cứu, xây dựng kế hoạch, báo cáo chuyên đề về một lĩnh vực chuyên môn"],
  [4, 400, "Công việc nghiên cứu, xây dựng văn bản quy phạm pháp luật, có nhiều bên tham gia"],
];

export const PRODUCTS: Product[] = [
  {
    key: "van-ban", level: 1, task: "Soạn thảo văn bản hành chính", detail: "Soạn thảo nội dung theo mẫu có sẵn",
    output: "Văn bản", points: 5, standard: true,
    titles: [
      "Soạn công văn, giấy mời, thông báo của phòng",
      "Soạn văn bản hành chính theo phân công của lãnh đạo phòng",
      "Soạn công văn đôn đốc đơn vị phối hợp gửi báo cáo",
      "Soạn thông báo kết luận các cuộc họp giao ban",
    ],
  },
  {
    key: "phat-hanh", level: 1, task: "Phát hành văn bản", detail: "Phát hành văn bản đi khi được cấp có thẩm quyền ký duyệt",
    output: "Lượt", points: 4,
    titles: ["Phát hành văn bản đi của Sở", "Phát hành văn bản đi và cập nhật sổ theo dõi văn bản"],
  },
  {
    key: "luu-tru", level: 1, task: "Lưu trữ hồ sơ, tài liệu", detail: "Sắp xếp, lưu kho hồ sơ, tài liệu",
    output: "Lượt", points: 4,
    titles: ["Sắp xếp, lưu kho hồ sơ công việc đã kết thúc", "Chỉnh lý hồ sơ, tài liệu trước khi nộp lưu"],
  },
  {
    key: "hau-can", level: 1, task: "Hậu cần phục vụ cuộc họp", detail: "Chuẩn bị giấy mời, phòng họp, tài liệu và các việc phục vụ cuộc họp",
    output: "Cuộc họp", points: 8,
    titles: ["Chuẩn bị các cuộc họp giao ban của Sở", "Phục vụ các cuộc họp của Ban Giám đốc", "Chuẩn bị hội nghị sơ kết của Sở"],
  },
  {
    key: "bao-cao-so-lieu", level: 2, task: "Báo cáo thông tin, số liệu theo yêu cầu", detail: "Thu thập, tổng hợp số liệu và lập báo cáo theo yêu cầu",
    output: "Báo cáo", points: 40,
    titles: [
      "Báo cáo số liệu thống kê khoa học và công nghệ của tỉnh",
      "Báo cáo tình hình thực hiện nhiệm vụ theo yêu cầu của Bộ Khoa học và Công nghệ",
      "Cung cấp số liệu phục vụ báo cáo kinh tế - xã hội của tỉnh",
      "Báo cáo số liệu chuyển đổi số của các cơ quan trong tỉnh",
    ],
  },
  {
    key: "cham-diem-cchc", level: 2, task: "Chấm điểm Chỉ số cải cách hành chính", detail: "Tự chấm điểm và chuẩn bị tài liệu kiểm chứng",
    output: "Bảng điểm", points: 30,
    titles: ["Tự chấm điểm Chỉ số cải cách hành chính của Sở", "Hoàn thiện tài liệu kiểm chứng Chỉ số cải cách hành chính"],
  },
  {
    key: "du-toan", level: 2, task: "Lập dự toán ngân sách nhà nước năm", detail: "Xây dựng dự toán thu, chi ngân sách của cơ quan",
    output: "Kế hoạch dự toán", points: 100,
    titles: ["Lập dự toán ngân sách nhà nước năm sau của Sở"],
  },
  {
    key: "quyet-toan", level: 2, task: "Biên bản, thông báo xét duyệt báo cáo quyết toán ngân sách", detail: "Xét duyệt báo cáo quyết toán và lập thông báo kết quả",
    output: "Thông báo", points: 50,
    titles: ["Xét duyệt báo cáo quyết toán ngân sách của đơn vị trực thuộc", "Thông báo xét duyệt quyết toán ngân sách năm trước"],
  },
  {
    key: "tra-loi-kien-nghi", level: 2, task: "Trả lời ý kiến, kiến nghị của cử tri, người dân, doanh nghiệp",
    detail: "Nghiên cứu đơn thư, soạn văn bản gửi cổng thông tin điện tử hoặc người dân, doanh nghiệp",
    output: "Công văn trả lời", points: 20,
    titles: [
      "Trả lời kiến nghị của doanh nghiệp về thủ tục đăng ký nhiệm vụ khoa học",
      "Trả lời ý kiến cử tri gửi tới kỳ họp Hội đồng nhân dân tỉnh",
      "Trả lời phản ánh của người dân trên Cổng thông tin điện tử của tỉnh",
    ],
  },
  {
    key: "bao-cao-chuyen-mon", level: 2, task: "Báo cáo tổng hợp về công tác chuyên môn theo định kỳ, đột xuất",
    detail: "Tổng hợp thông tin, số liệu, lập báo cáo chuyên môn gửi cơ quan cấp trên",
    output: "Báo cáo chuyên môn", points: 30,
    titles: [
      "Báo cáo kết quả công tác tháng của phòng",
      "Báo cáo chuyên đề gửi Bộ Khoa học và Công nghệ",
      "Báo cáo tình hình triển khai nhiệm vụ chuyên môn trong quý",
    ],
  },
  {
    key: "tham-dinh-tdkt", level: 2, task: "Thẩm định hồ sơ về công tác thi đua, khen thưởng",
    detail: "Nghiên cứu hồ sơ, lập báo cáo thẩm định trình cấp có thẩm quyền",
    output: "Báo cáo thẩm định", points: 15,
    titles: ["Thẩm định hồ sơ đề nghị khen thưởng", "Thẩm định hồ sơ thi đua của các tập thể, cá nhân"],
  },
  {
    key: "lay-y-kien", level: 2, task: "Lấy ý kiến của các cơ quan, tổ chức liên quan về dự thảo văn bản",
    detail: "Gửi dự thảo, tổng hợp và giải trình ý kiến góp ý",
    output: "Bản tổng hợp ý kiến", points: 40,
    titles: ["Tổng hợp ý kiến góp ý dự thảo quy định của tỉnh"],
  },
  {
    key: "don-thu", level: 3, task: "Văn bản tham mưu xử lý đơn thư", detail: "Nghiên cứu đơn thư, xác minh và đề xuất hướng xử lý",
    output: "Văn bản", points: 80,
    titles: ["Tham mưu xử lý đơn kiến nghị của tổ chức khoa học và công nghệ", "Tham mưu xử lý đơn phản ánh về đo lường, chất lượng sản phẩm"],
  },
  {
    key: "nckh", level: 3, task: "Báo cáo nghiên cứu khoa học cấp tỉnh", detail: "Nghiên cứu, tổng hợp và viết báo cáo đề tài cấp tỉnh",
    output: "Đề án", points: 250,
    titles: [
      "Báo cáo đề tài cấp tỉnh về ứng dụng công nghệ trong sản xuất nông nghiệp",
      "Báo cáo đề tài cấp tỉnh về đổi mới sáng tạo trong doanh nghiệp nhỏ và vừa",
    ],
  },
  {
    key: "dai-hoi-don-vi", level: 3, task: "Báo cáo phục vụ Đại hội Đảng đơn vị", detail: "Xây dựng dự thảo báo cáo chính trị của đơn vị",
    output: "Báo cáo", points: 260,
    titles: ["Dự thảo báo cáo chính trị trình Đại hội Đảng bộ Sở"],
  },
  {
    key: "phat-bieu", level: 3, task: "Bài phát biểu, trả lời phỏng vấn của lãnh đạo", detail: "Chuẩn bị nội dung phát biểu hoặc trả lời phỏng vấn",
    output: "Văn bản", points: 180,
    titles: ["Bài phát biểu của lãnh đạo Sở tại hội nghị của tỉnh", "Nội dung trả lời phỏng vấn báo chí của lãnh đạo Sở"],
  },
  {
    key: "gop-y-vbqppl", level: 3, task: "Tham gia ý kiến đối với dự thảo văn bản quy phạm pháp luật",
    detail: "Nghiên cứu dự thảo, soạn công văn tham gia ý kiến gửi đơn vị chủ trì",
    output: "Công văn tham gia ý kiến", points: 60,
    titles: [
      "Tham gia ý kiến dự thảo nghị định của Chính phủ",
      "Tham gia ý kiến dự thảo quyết định của Ủy ban nhân dân tỉnh",
      "Tham gia ý kiến dự thảo thông tư của Bộ Khoa học và Công nghệ",
    ],
  },
  {
    key: "hoi-thao", level: 3, task: "Hội thảo lấy ý kiến góp ý", detail: "Chuẩn bị tài liệu và tổ chức hội thảo lấy ý kiến",
    output: "Tài liệu hội thảo", points: 100,
    titles: ["Tổ chức hội thảo lấy ý kiến dự thảo quy định của tỉnh"],
  },
  {
    key: "dai-hoi-tinh", level: 4, task: "Báo cáo đại hội đảng cấp tỉnh", detail: "Tham gia xây dựng báo cáo trình đại hội Đảng bộ tỉnh",
    output: "Báo cáo", points: 380,
    titles: ["Phần khoa học và công nghệ trong báo cáo trình đại hội Đảng bộ tỉnh"],
  },
  {
    key: "du-thao-vbqppl", level: 4, task: "Xây dựng dự thảo văn bản quy phạm pháp luật của tỉnh",
    detail: "Xây dựng đề cương, dự thảo và hoàn thiện dự thảo trình cấp có thẩm quyền",
    output: "Dự thảo văn bản", points: 320,
    titles: [
      "Dự thảo quy định quản lý nhiệm vụ khoa học và công nghệ của tỉnh",
      "Dự thảo quy định về chuyển đổi số trong cơ quan nhà nước của tỉnh",
    ],
  },
];

export const NEXT_YEAR_POINTS: Record<string, number> = { "phat-hanh": 3 };

export const NEXT_YEAR_PRODUCTS: Product[] = [
  {
    key: "nen-tang-so", level: 2, task: "Vận hành nền tảng số dùng chung của tỉnh", detail: "Theo dõi, xử lý sự cố và báo cáo tình hình vận hành",
    output: "Báo cáo vận hành", points: 60, titles: [],
  },
  {
    key: "huong-dan-cds", level: 2, task: "Hướng dẫn chuyển đổi số cho cơ quan, đơn vị", detail: "Soạn tài liệu và hướng dẫn trực tiếp cho cơ quan, đơn vị",
    output: "Tài liệu hướng dẫn", points: 25, titles: [],
  },
];

export const EXTRA_WORK: ExtraWork[] = [
  {
    key: "ra-soat-du-lieu", basis: "outside", output: "Báo cáo rà soát", coefficient: 6,
    titles: ["Rà soát dữ liệu công chức của Sở theo Nghị định 27/2026/NĐ-CP"],
  },
  {
    key: "khao-sat-cong-nghe", basis: "outside", output: "Báo cáo khảo sát", coefficient: 10,
    titles: ["Khảo sát nhu cầu đổi mới công nghệ của doanh nghiệp trong tỉnh"],
  },
  {
    key: "an-toan-thong-tin", basis: "outside", output: "Biên bản kiểm tra", coefficient: 8,
    titles: ["Kiểm tra an toàn thông tin các hệ thống của Sở"],
  },
  {
    key: "tiep-cong-dan", basis: "hours", output: "Buổi tiếp công dân", hours: [3, 4],
    titles: ["Tham gia tiếp công dân định kỳ của Sở"],
  },
  {
    key: "ho-tro-truc-tuyen", basis: "hours", output: "Cuộc họp trực tuyến", hours: [2, 6],
    titles: ["Hỗ trợ kỹ thuật các cuộc họp trực tuyến của Sở", "Hỗ trợ kỹ thuật hội nghị trực tuyến với Ủy ban nhân dân tỉnh"],
  },
];

export const ORG_RATINGS: [string, "excellent" | "good"][] = [
  ["SKHCN", "excellent"],
  ["SKHCN-VP", "good"],
  ["SKHCN-KHTC", "excellent"],
  ["SKHCN-QLKH", "excellent"],
  ["SKHCN-QLCN", "good"],
  ["SKHCN-CDS", "excellent"],
];

export const TEXTS = {
  strengths: {
    excellent: [
      "Hoàn thành toàn bộ sản phẩm đúng hạn, chất lượng tốt.",
      "Chủ động đề xuất cách làm mới và hỗ trợ đồng nghiệp trong phòng.",
      "Sản phẩm được lãnh đạo đánh giá cao, không phải làm lại.",
    ],
    good: [
      "Hoàn thành phần lớn sản phẩm đúng hạn.",
      "Phối hợp tốt với các phòng khi thực hiện nhiệm vụ.",
      "Chấp hành tốt kỷ luật, kỷ cương hành chính.",
    ],
    fair: ["Chấp hành đúng thời gian làm việc.", "Hoàn thành các sản phẩm thường xuyên được giao."],
    weak: ["Đã cố gắng hoàn thành một phần sản phẩm được giao."],
  },
  weaknesses: {
    excellent: ["Chưa có hạn chế đáng kể.", "Cần chia sẻ thêm kinh nghiệm cho đồng nghiệp mới."],
    good: ["Một số sản phẩm còn chậm so với hạn.", "Có sản phẩm phải chỉnh sửa theo ý kiến của lãnh đạo phòng."],
    fair: ["Nhiều sản phẩm còn chậm tiến độ.", "Chất lượng một số sản phẩm chưa đạt, phải làm lại."],
    weak: ["Nhiều sản phẩm chậm tiến độ và phải làm lại."],
  },
  comments: {
    excellent: ["Hoàn thành xuất sắc nhiệm vụ trong tháng.", "Đồng ý với kết quả tự đánh giá."],
    good: ["Đồng ý với kết quả tự đánh giá. Cần chú ý tiến độ của một số sản phẩm.", "Hoàn thành tốt nhiệm vụ được giao."],
    fair: ["Cần tập trung hơn để bảo đảm tiến độ và chất lượng sản phẩm.", "Đề nghị rút kinh nghiệm về tiến độ."],
    weak: ["Kết quả tháng chưa đạt yêu cầu. Đề nghị có kế hoạch khắc phục trong tháng sau."],
  },
  adjustments: [
    { criterion: "II.4", amount: 0.5, reason: "Còn để người dân phản ánh chậm trả lời văn bản trong tháng" },
    { criterion: "II.3", amount: 0.5, reason: "Có sản phẩm sai sót phải sửa lại nhiều lần trong tháng" },
    { criterion: "II.4", amount: 0.5, reason: "Chưa chủ động phối hợp với phòng bạn khi triển khai nhiệm vụ" },
  ],
  weakAdjustments: [
    { criterion: "II.2", amount: 1, reason: "Không bảo đảm tiến độ của phần lớn nhiệm vụ được giao trong tháng" },
    { criterion: "II.3", amount: 1, reason: "Nhiều sản phẩm phải làm lại vì chưa kiểm tra kỹ trước khi trình" },
  ],
  delayExcuses: [
    "Chậm do đơn vị phối hợp gửi số liệu muộn so với kế hoạch",
    "Chậm do lãnh đạo Sở thay đổi yêu cầu về nội dung báo cáo",
    "Chậm do hệ thống phần mềm của tỉnh tạm dừng để nâng cấp",
  ],
  qualityExcuses: [
    "Làm lại do cấp trên thay đổi yêu cầu sau khi đã duyệt đề cương",
    "Làm lại do có văn bản quy định mới ban hành trong thời gian thực hiện",
  ],
  outsideReason: "Nhiệm vụ phát sinh theo chỉ đạo của lãnh đạo Sở, chưa có sản phẩm tương ứng trong danh mục",
  organizing: "Phòng còn nhiều sản phẩm chậm tiến độ, việc đôn đốc chưa kịp thời",
  unity: "Trong tháng còn để xảy ra ý kiến trái chiều kéo dài trong tập thể",
  discipline: "Khiển trách do vi phạm quy chế quản lý, sử dụng tài liệu của cơ quan",
  absences: {
    maternity: "Nghỉ chế độ thai sản",
    sick: "Nghỉ ốm có giấy xác nhận của cơ sở khám bệnh, chữa bệnh",
    unpaid: "Nghỉ việc riêng không hưởng lương theo đơn đã được duyệt",
  },
  handling: {
    excellent: "Đề nghị xét khen thưởng cuối năm và đưa vào nguồn quy hoạch của Sở.",
    good: "Tiếp tục bố trí ở vị trí việc làm hiện tại. Xét tiền thưởng cuối năm theo quy chế của Sở.",
    pass: "Tiếp tục bố trí ở vị trí việc làm hiện tại. Lập kế hoạch khắc phục tiến độ thực hiện nhiệm vụ.",
    fail: "Xem xét bố trí vào vị trí việc làm thấp hơn theo điểm đ khoản 3 Điều 23.",
  },
  catalogReturn:
    "Đề nghị bổ sung vào nhóm 2 sản phẩm vận hành nền tảng số dùng chung của tỉnh và sản phẩm hướng dẫn chuyển đổi số cho cơ quan, đơn vị rồi trình lại.",
  appeals: {
    rejected: "Đề nghị xem xét lại việc trừ điểm tiến độ của báo cáo số liệu vì đã gửi bản nháp đúng hạn qua thư điện tử.",
    rejectedReply: "Bản nháp gửi qua thư điện tử chưa phải là sản phẩm hoàn thành. Giữ nguyên kết quả đánh giá.",
    weak: "Đề nghị xem xét lại kết quả của tháng vì hai sản phẩm phải làm lại do yêu cầu thay đổi sau khi giao việc.",
    overdue: "Đề nghị xem xét lại điểm chất lượng của báo cáo chuyên đề vì phần chỉnh sửa do phòng bạn bổ sung yêu cầu.",
    accepted: "Đề nghị xem xét lại điểm tiến độ của báo cáo chuyên đề vì phòng bạn gửi số liệu chậm so với kế hoạch đã thống nhất.",
    acceptedReply:
      "Hồ sơ cho thấy phòng bạn gửi số liệu chậm 3 ngày so với kế hoạch. Không trừ điểm tiến độ của báo cáo này và tính lại điểm tiêu chí kết quả của tháng.",
  },
  reworks: [
    "Số liệu ở phần tổng hợp chưa khớp với báo cáo của các đơn vị, đề nghị rà soát lại và ghi rõ nguồn số liệu",
    "Thể thức văn bản chưa đúng quy định về công tác văn thư, đề nghị chỉnh sửa trước khi trình lãnh đạo Sở ký",
    "Phần đề xuất còn chung chung, cần nêu rõ giải pháp, thời hạn và đơn vị chịu trách nhiệm thực hiện",
  ],
  approvals: ["Sản phẩm đạt yêu cầu.", "Đạt yêu cầu, chuyển văn thư lưu hồ sơ.", "Nội dung đầy đủ, trình bày rõ ràng."],
  unable: "Báo cáo cần số liệu của ba doanh nghiệp đang tạm dừng hoạt động, không thể thu thập trong thời hạn được giao",
  transferUnable: "Được cử đi bồi dưỡng tập trung hai tuần nên không bảo đảm được thời hạn của công việc này",
  transferNote: "Chuyển cho đồng chí cùng phòng đã làm công việc tương tự ở các tháng trước.",
  logs: {
    start: [
      "Nghiên cứu yêu cầu và các văn bản liên quan",
      "Thu thập thông tin, số liệu từ các đơn vị",
      "Trao đổi với lãnh đạo phòng về yêu cầu của sản phẩm",
    ],
    middle: ["Soạn dự thảo sản phẩm", "Tổng hợp, đối chiếu số liệu đã thu thập", "Phối hợp với phòng bạn để thống nhất nội dung"],
    end: ["Hoàn thiện sản phẩm và nộp lên hệ thống", "Chỉnh sửa theo góp ý của lãnh đạo phòng", "Rà soát lần cuối trước khi trình ký"],
  },
};

export interface SampleRequest {
  official: string;
  status: "pending" | "accepted" | "rejected";
  product?: string;
  coefficient?: number;
  output?: string;
  title?: string;
  quantity?: number;
  reason: string;
  decision?: string;
}

export const REQUESTS: SampleRequest[] = [
  {
    official: "tbnam", status: "pending", product: "bao-cao-so-lieu", quantity: 1,
    title: "Cung cấp số liệu doanh nghiệp khoa học và công nghệ cho Sở Tài chính",
    reason: "Sở Tài chính đề nghị cung cấp số liệu gấp để tổng hợp báo cáo kinh tế - xã hội cuối năm của tỉnh",
  },
  {
    official: "katuan", status: "pending", coefficient: 4, output: "Báo cáo", quantity: 1,
    title: "Tổng hợp kết quả đánh giá đề tài cấp cơ sở trong năm",
    reason: "Hội đồng khoa học của Sở yêu cầu tổng hợp kết quả đánh giá trước phiên họp cuối năm, việc này chưa có trong kế hoạch tháng",
  },
  {
    official: "hdkhoa", status: "rejected", coefficient: 3, output: "Báo cáo khảo sát", quantity: 1,
    title: "Khảo sát mức độ sử dụng chữ ký số của công chức trong Sở",
    reason: "Còn nhiều văn bản ký tay, cần khảo sát để đề xuất giải pháp tăng tỷ lệ ký số của công chức trong Sở",
    decision: "Nội dung này đã có trong kế hoạch chuyển đổi số của quý sau, chưa cần thực hiện riêng trong tháng này",
  },
  {
    official: "cnhan", status: "accepted",
    reason: "Ủy ban nhân dân tỉnh yêu cầu báo cáo nhanh số liệu giải ngân vốn sự nghiệp khoa học trong ba ngày làm việc",
  },
];

export const TEMPLATES: [RegExp, string][] = [
  [/^(Văn bản|Công văn|Thông báo|Dự thảo văn bản)/, "cong-van"],
  [/^(Biên bản|Cuộc họp|Buổi tiếp|Lượt)/, "bien-ban"],
  [/./, "bao-cao"],
];
