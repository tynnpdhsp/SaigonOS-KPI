// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { TestDatabase } from "./support/database.ts";
import { organization, type Organization } from "./support/fixtures.ts";

let db: TestDatabase;
let org: Organization;

const GROUPS = [
  { level: 1, max_points: 100 },
  { level: 2, max_points: 200 },
];

const PRODUCTS = [
  { level: 1, task: "Soạn thảo văn bản hành chính đơn giản", detail: "Soạn thảo nội dung theo mẫu có sẵn", output: "Văn bản", points: 5, is_standard: true },
  { level: 1, task: "Phát hành văn bản", detail: "Phát hành văn bản đi khi được cấp có thẩm quyền ký duyệt", output: "Lượt", points: 3 },
  { level: 1, task: "Hậu cần phục vụ cuộc họp", output: "Cuộc họp", points: 8 },
  { level: 2, task: "Báo cáo thông tin, số liệu theo yêu cầu", output: "Báo cáo", points: 40 },
];

const LONG_REASON = "Nhóm 2 còn thiếu sản phẩm báo cáo chuyên đề, đề nghị bổ sung trước khi trình lại.";

async function draft(year: number): Promise<number> {
  const [row] = await db.as(org.hr.caller, "INSERT INTO catalogs (year, name) VALUES ($1, $2) RETURNING id", [
    year,
    `Danh mục sản phẩm năm ${year}`,
  ]);
  return Number(row!.id);
}

async function importInto(catalog: number, products = PRODUCTS): Promise<void> {
  await db.as(org.hr.caller, "SELECT import_catalog($1, $2::jsonb, $3::jsonb)", [catalog, JSON.stringify(GROUPS), JSON.stringify(products)]);
}

async function status(catalog: number): Promise<string> {
  const [row] = await db.owner("SELECT status FROM catalogs WHERE id = $1", [catalog]);
  return String(row!.status);
}

before(async () => {
  db = await TestDatabase.create();
  org = await organization(db);
});

after(async () => {
  await db.drop();
});

test("only personnel build a draft catalog through the api", async () => {
  const catalog = await draft(2030);
  await db.as(org.hr.caller, "INSERT INTO complexity_groups (catalog_id, level, max_points) VALUES ($1, 1, 100)", [catalog]);
  const [product] = await db.as(
    org.hr.caller,
    "INSERT INTO products (catalog_id, level, task, output, points) VALUES ($1, 1, 'Soạn thảo văn bản hành chính', 'Văn bản', 5) RETURNING id",
    [catalog],
  );
  await db.as(org.hr.caller, "SELECT choose_standard($1)", [product!.id]);
  await db.as(org.hr.caller, "UPDATE catalogs SET standard_hours = 2 WHERE id = $1", [catalog]);
  await assert.rejects(
    db.as(org.staffA1.caller, "INSERT INTO products (catalog_id, level, task, output, points) VALUES ($1, 1, 'Thêm', 'Văn bản', 4)", [catalog]),
    /row-level security/,
  );
  await db.as(org.director.caller, "DELETE FROM products WHERE catalog_id = $1", [catalog]);
  const [left] = await db.owner("SELECT count(*)::int AS n FROM products WHERE catalog_id = $1", [catalog]);
  assert.equal(left!.n, 1);
  await assert.rejects(db.as(org.hr.caller, "UPDATE catalogs SET status = 'approved' WHERE id = $1", [catalog]), /permission denied/);
  await assert.rejects(db.as(org.hr.caller, "UPDATE products SET is_standard = false WHERE id = $1", [product!.id]), /permission denied/);
  for (const call of ["SELECT choose_standard($1)", "SELECT submit_catalog($1)"]) {
    await assert.rejects(db.as(org.staffA1.caller, call, [call.includes("choose") ? product!.id : catalog]), /Chỉ tổ chức cán bộ/);
  }
  await assert.rejects(db.as(org.staffA1.caller, "SELECT import_catalog($1, '[]', '[]')", [catalog]), /Chỉ tổ chức cán bộ/);
  await db.as(org.hr.caller, "DELETE FROM catalogs WHERE id = $1", [catalog]);
  const [gone] = await db.owner("SELECT count(*)::int AS n FROM catalogs WHERE id = $1", [catalog]);
  assert.equal(gone!.n, 0);
});

test("importing a file replaces the draft and gives the coefficients of the handbook", async () => {
  const catalog = await draft(2031);
  await importInto(catalog, PRODUCTS.slice(0, 2));
  await importInto(catalog);
  const rows = await db.as(
    org.staffB1.caller,
    "SELECT task, level, coefficient::float AS coefficient, is_standard FROM catalog_products WHERE catalog_id = $1 ORDER BY id",
    [catalog],
  );
  assert.deepEqual(
    rows.map((row) => [row.task, row.coefficient]),
    [
      ["Soạn thảo văn bản hành chính đơn giản", 1],
      ["Phát hành văn bản", 0.6],
      ["Hậu cần phục vụ cuộc họp", 1.6],
      ["Báo cáo thông tin, số liệu theo yêu cầu", 8],
    ],
  );
  await assert.rejects(
    db.as(org.hr.caller, "SELECT import_catalog($1, $2::jsonb, '[]')", [catalog, JSON.stringify(GROUPS)]),
    /không có sản phẩm nào/,
  );
  await assert.rejects(importInto(catalog, [{ ...PRODUCTS[0]!, points: 120 }]), /vượt khung điểm tối đa 100.0 của nhóm 1/);
  const [kept] = await db.owner("SELECT count(*)::int AS n FROM products WHERE catalog_id = $1", [catalog]);
  assert.equal(kept!.n, PRODUCTS.length);
});

test("choosing another standard product moves the mark and the coefficients", async () => {
  const catalog = await draft(2032);
  await importInto(catalog);
  const [meeting] = await db.owner("SELECT id FROM products WHERE catalog_id = $1 AND task = 'Hậu cần phục vụ cuộc họp'", [catalog]);
  await db.as(org.hr.caller, "SELECT choose_standard($1)", [meeting!.id]);
  const rows = await db.owner(
    "SELECT task, is_standard, coefficient::float AS coefficient FROM catalog_products WHERE catalog_id = $1 ORDER BY id",
    [catalog],
  );
  assert.deepEqual(
    rows.filter((row) => row.is_standard).map((row) => row.task),
    ["Hậu cần phục vụ cuộc họp"],
  );
  assert.deepEqual(
    rows.map((row) => row.coefficient),
    [0.6, 0.4, 1, 5],
  );
});

test("personnel submit and the head of the managing body returns with a reason or approves", async () => {
  const catalog = await draft(2027);
  await importInto(catalog);
  await db.as(org.hr.caller, "SELECT submit_catalog($1)", [catalog]);
  assert.equal(await status(catalog), "submitted");
  const [submitted] = await db.owner("SELECT submitted_by FROM catalogs WHERE id = $1", [catalog]);
  assert.equal(submitted!.submitted_by, org.hr.id);
  const [notice] = await db.superuser(
    "SELECT title, link FROM core.notifications WHERE recipient = 'u-superior' AND dedup_key LIKE $1",
    [`catalog:${catalog}:%`],
  );
  assert.deepEqual(notice, { title: "Danh mục sản phẩm năm 2027 chờ phê duyệt", link: `/apps/kpi/catalogs/${catalog}` });
  const [telegram] = await db.superuser("SELECT count(*)::int AS n FROM core.deliveries WHERE channel = 'telegram' AND dedup_key LIKE $1", [
    `catalog:${catalog}:%`,
  ]);
  assert.equal(telegram!.n, 1);

  await assert.rejects(db.as(org.hr.caller, "UPDATE catalogs SET name = 'Đổi tên' WHERE id = $1", [catalog]), /đang chờ phê duyệt/);
  await assert.rejects(importInto(catalog), /không còn là bản nháp/);
  await assert.rejects(db.as(org.hr.caller, "SELECT submit_catalog($1)", [catalog]), /không còn là bản nháp/);
  for (const person of [org.director, org.hr, org.headA]) {
    await assert.rejects(db.as(person.caller, "SELECT approve_catalog($1)", [catalog]), /Chỉ người đứng đầu cơ quan quản lý/);
  }
  await assert.rejects(db.as(org.superior.caller, "SELECT return_catalog($1, 'Chưa đủ')", [catalog]), /ít nhất 50 ký tự/);

  await db.as(org.superior.caller, "SELECT return_catalog($1, $2)", [catalog, LONG_REASON]);
  assert.equal(await status(catalog), "draft");
  const [returned] = await db.superuser(
    "SELECT title FROM core.notifications WHERE recipient = 'u-hr' AND dedup_key LIKE $1",
    [`catalog:${catalog}:%`],
  );
  assert.equal(returned!.title, "Danh mục sản phẩm năm 2027 bị trả lại");
  await db.as(org.hr.caller, "UPDATE catalogs SET standard_hours = 2 WHERE id = $1", [catalog]);
  await db.as(org.hr.caller, "SELECT submit_catalog($1)", [catalog]);
  await db.as(org.superior.caller, "SELECT approve_catalog($1)", [catalog]);
  const [approved] = await db.owner("SELECT status, approved_by FROM catalogs WHERE id = $1", [catalog]);
  assert.deepEqual(approved, { status: "approved", approved_by: "u-superior" });

  const reviews = await db.as(org.staffA1.caller, "SELECT action, reason, acted_by FROM catalog_reviews WHERE catalog_id = $1 ORDER BY id", [
    catalog,
  ]);
  assert.deepEqual(
    reviews.map((row) => [row.action, row.reason, row.acted_by]),
    [
      ["submit", null, org.hr.id],
      ["return", LONG_REASON, org.superior.id],
      ["submit", null, org.hr.id],
      ["approve", null, org.superior.id],
    ],
  );
  const notices = await db.superuser(
    `SELECT n.title, EXISTS (SELECT FROM core.deliveries AS d WHERE d.dedup_key = n.dedup_key AND d.channel = 'telegram') AS telegram
     FROM core.notifications AS n WHERE n.recipient = 'u-hr' AND n.dedup_key LIKE $1 ORDER BY n.created_at`,
    [`catalog:${catalog}:%`],
  );
  assert.deepEqual(notices, [
    { title: "Danh mục sản phẩm năm 2027 bị trả lại", telegram: true },
    { title: "Danh mục sản phẩm năm 2027 đã được phê duyệt", telegram: false },
  ]);
  await assert.rejects(db.as(org.hr.caller, "UPDATE catalogs SET name = 'Đổi tên' WHERE id = $1", [catalog]), /đã được phê duyệt/);
  await assert.rejects(db.as(org.hr.caller, "DELETE FROM catalogs WHERE id = $1", [catalog]), /đã được phê duyệt/);
});

test("a year keeps a single approved catalog", async () => {
  const catalog = await draft(2027);
  await importInto(catalog);
  await assert.rejects(db.as(org.hr.caller, "SELECT submit_catalog($1)", [catalog]), /Năm 2027 đã có danh mục được phê duyệt/);
  const empty = await draft(2033);
  await assert.rejects(db.as(org.hr.caller, "SELECT submit_catalog($1)", [empty]), /đúng một sản phẩm chuẩn/);
});
