// SPDX-License-Identifier: Apache-2.0
import type { TestDatabase } from "./database.ts";

export interface SampleProduct {
  task: string;
  output: string;
  level: number;
  points: number;
  coefficient: number;
  standard?: boolean;
}

export const APPENDIX_IV: SampleProduct[] = [
  { task: "Soạn thảo văn bản hành chính", output: "Văn bản", level: 1, points: 5, coefficient: 1, standard: true },
  { task: "Phát hành văn bản", output: "Lượt", level: 1, points: 4, coefficient: 0.8 },
  { task: "Lưu trữ hồ sơ, tài liệu", output: "Lượt", level: 1, points: 4, coefficient: 0.8 },
  { task: "Hậu cần phục vụ cuộc họp", output: "Cuộc họp", level: 1, points: 8, coefficient: 1.6 },
  { task: "Báo cáo thông tin, số liệu theo yêu cầu", output: "Báo cáo", level: 2, points: 40, coefficient: 8 },
  { task: "Chấm điểm Chỉ số cải cách hành chính", output: "Bảng điểm", level: 2, points: 30, coefficient: 6 },
  { task: "Lập dự toán ngân sách nhà nước năm", output: "Kế hoạch dự toán", level: 2, points: 100, coefficient: 20 },
  { task: "Biên bản, thông báo xét duyệt báo cáo quyết toán ngân sách", output: "Thông báo", level: 2, points: 50, coefficient: 10 },
  { task: "Văn bản tham mưu xử lý đơn thư", output: "Văn bản", level: 3, points: 80, coefficient: 16 },
  { task: "Báo cáo nghiên cứu khoa học cấp tỉnh", output: "Đề án", level: 3, points: 250, coefficient: 50 },
  { task: "Báo cáo phục vụ Đại hội Đảng đơn vị", output: "Báo cáo", level: 3, points: 260, coefficient: 52 },
  { task: "Bài phát biểu, trả lời phỏng vấn của lãnh đạo", output: "Văn bản", level: 3, points: 180, coefficient: 36 },
  { task: "Báo cáo đại hội đảng cấp tỉnh", output: "Báo cáo", level: 4, points: 380, coefficient: 76 },
  { task: "Xây dựng dự thảo Nghị định", output: "Nghị định", level: 4, points: 400, coefficient: 80 },
  { task: "Xây dựng thông tư hướng dẫn", output: "Thông tư", level: 4, points: 280, coefficient: 56 },
  { task: "Xây dựng đề án cấp quốc gia", output: "Đề án", level: 5, points: 500, coefficient: 100 },
  { task: "Xây dựng Nghị quyết Trung ương", output: "Nghị quyết", level: 5, points: 450, coefficient: 90 },
];

export async function approvedCatalog(db: TestDatabase, year = 2026): Promise<{ catalog: number; products: number[] }> {
  const sample = await sampleCatalog(db, year);
  await db.owner(
    "UPDATE catalogs SET standard_hours = 2, status = 'approved', approved_by = 'u-director', approved_at = now() WHERE id = $1",
    [sample.catalog],
  );
  return sample;
}

export async function sampleCatalog(db: TestDatabase, year = 2026): Promise<{ catalog: number; products: number[] }> {
  const [row] = await db.owner("INSERT INTO catalogs (year, name) VALUES ($1, $2) RETURNING id", [
    year,
    `Danh mục sản phẩm năm ${year}`,
  ]);
  const catalog = Number(row!.id);
  await db.owner(
    "INSERT INTO complexity_groups (catalog_id, level, max_points) SELECT $1, level, level * 100 FROM generate_series(1, 5) AS level",
    [catalog],
  );
  const products: number[] = [];
  for (const product of APPENDIX_IV) {
    const [inserted] = await db.owner(
      "INSERT INTO products (catalog_id, level, task, output, points, is_standard) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
      [catalog, product.level, product.task, product.output, product.points, product.standard ?? false],
    );
    products.push(Number(inserted!.id));
  }
  return { catalog, products };
}
