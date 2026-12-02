// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { APPENDIX_IV, sampleCatalog } from "./support/catalog.ts";
import { TestDatabase } from "./support/database.ts";
import { organization, type Organization } from "./support/fixtures.ts";

let db: TestDatabase;
let org: Organization;
let catalog: number;

before(async () => {
  db = await TestDatabase.create();
  org = await organization(db);
  ({ catalog } = await sampleCatalog(db));
});

after(async () => {
  await db.drop();
});

test("coefficients match the table of Appendix IV of the handbook", async () => {
  const rows = await db.as(
    org.staffA1.caller,
    "SELECT task, coefficient::float AS coefficient FROM catalog_products WHERE catalog_id = $1 ORDER BY id",
    [catalog],
  );
  assert.deepEqual(
    rows,
    APPENDIX_IV.map((product) => ({ task: product.task, coefficient: product.coefficient })),
  );
});

test("coefficients are rounded to one decimal place", async () => {
  const [row] = await db.owner("SELECT coefficient(3, 5)::float AS a, coefficient(11, 4)::float AS b, coefficient(1, 3)::float AS c");
  assert.deepEqual(row, { a: 0.6, b: 2.8, c: 0.3 });
});

test("points cannot exceed the frame of the group", async () => {
  await assert.rejects(
    db.owner("INSERT INTO products (catalog_id, level, task, output, points) VALUES ($1, 1, 'Quá khung', 'Văn bản', 101)", [catalog]),
    /vượt khung điểm tối đa 100.0 của nhóm 1/,
  );
  await assert.rejects(db.owner("UPDATE complexity_groups SET max_points = 4 WHERE catalog_id = $1 AND level = 1", [catalog]), /vượt khung điểm mới/);
});

test("a catalog has a single standard product", async () => {
  await assert.rejects(
    db.owner("INSERT INTO products (catalog_id, level, task, output, points, is_standard) VALUES ($1, 1, 'Chuẩn thứ hai', 'Văn bản', 5, true)", [catalog]),
    /products_one_standard/,
  );
});

test("an approved catalog is locked", async () => {
  const [draft] = await db.owner("INSERT INTO catalogs (year, name) VALUES (2027, 'Không có sản phẩm chuẩn') RETURNING id");
  await assert.rejects(
    db.flow("UPDATE catalogs SET status = 'approved', approved_at = now() WHERE id = $1", [draft!.id]),
    /đúng một sản phẩm chuẩn/,
  );
  await assert.rejects(
    db.owner("UPDATE catalogs SET status = 'approved', approved_by = 'u-superior', approved_at = now() WHERE id = $1", [catalog]),
    /submit_catalog, return_catalog, approve_catalog/,
  );
  await db.flow("UPDATE catalogs SET status = 'approved', approved_by = 'u-superior', approved_at = now() WHERE id = $1", [catalog]);
  await assert.rejects(db.owner("UPDATE products SET points = 6 WHERE catalog_id = $1 AND is_standard", [catalog]), /đã được phê duyệt/);
  await assert.rejects(
    db.owner("INSERT INTO products (catalog_id, level, task, output, points) VALUES ($1, 1, 'Mới', 'Văn bản', 5)", [catalog]),
    /đã được phê duyệt/,
  );
  await assert.rejects(db.owner("UPDATE catalogs SET name = 'Đổi tên' WHERE id = $1", [catalog]), /đã được phê duyệt/);
  await assert.rejects(db.owner("DELETE FROM catalogs WHERE id = $1", [catalog]), /đã được phê duyệt/);
});

test("everyone reads catalogs and nobody changes an approved one through the api", async () => {
  const count = "SELECT count(*)::int AS n FROM products WHERE catalog_id = $1";
  const [before] = await db.as(org.staffB1.caller, count, [catalog]);
  assert.equal(before!.n, APPENDIX_IV.length);
  await db.as(org.staffB1.caller, "DELETE FROM products WHERE catalog_id = $1", [catalog]);
  await assert.rejects(db.as(org.hr.caller, "DELETE FROM products WHERE catalog_id = $1", [catalog]), /đã được phê duyệt/);
  const [after] = await db.as(org.staffB1.caller, count, [catalog]);
  assert.equal(after!.n, APPENDIX_IV.length);
});
