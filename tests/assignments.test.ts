// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { approvedCatalog } from "./support/catalog.ts";
import { TestDatabase } from "./support/database.ts";
import { organization, type Organization } from "./support/fixtures.ts";

let db: TestDatabase;
let org: Organization;
let products: number[];
let november: number;

before(async () => {
  db = await TestDatabase.create();
  org = await organization(db);
  ({ products } = await approvedCatalog(db));
  const [row] = await db.owner("INSERT INTO periods (year, number) VALUES (2026, 11) RETURNING id");
  november = Number(row!.id);
});

after(async () => {
  await db.drop();
});

const ASSIGN = `INSERT INTO assignments (period_id, official_id, product_id, title, quantity, due_on)
  VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, coefficient::float, output, assigned_by`;

test("periods follow the year end on 15 December", async () => {
  const rows = await db.owner(
    `SELECT kind, number, due_from::text, due_to::text FROM (VALUES ('month', 1), ('month', 6), ('month', 12), ('quarter', 1), ('quarter', 4))
       AS p (kind, number), period_bounds(kind, 2026, number, 15) ORDER BY kind, number`,
  );
  assert.deepEqual(rows, [
    { kind: "month", number: 1, due_from: "2025-12-16", due_to: "2026-01-31" },
    { kind: "month", number: 6, due_from: "2026-06-01", due_to: "2026-06-30" },
    { kind: "month", number: 12, due_from: "2026-12-01", due_to: "2026-12-15" },
    { kind: "quarter", number: 1, due_from: "2025-12-16", due_to: "2026-03-31" },
    { kind: "quarter", number: 4, due_from: "2026-10-01", due_to: "2026-12-15" },
  ]);
  const [row] = await db.owner("SELECT due_from::text, due_to::text FROM periods WHERE id = $1", [november]);
  assert.deepEqual(row, { due_from: "2026-11-01", due_to: "2026-11-30" });
  await assert.rejects(db.owner("INSERT INTO periods (kind, year, number) VALUES ('quarter', 2026, 4)"), /không trộn kỳ tháng và kỳ quý/);
});

test("a task keeps the coefficient of the approved catalog at the time it is assigned", async () => {
  const [row] = await db.as(org.headA.caller, ASSIGN, [november, org.staffA1.id, products[3], "Chuẩn bị họp giao ban", 2, "2026-11-20"]);
  assert.deepEqual({ ...row, id: undefined }, { id: undefined, coefficient: 1.6, output: "Cuộc họp", assigned_by: org.headA.id });
  const [draft] = await db.owner("INSERT INTO catalogs (year, name) VALUES (2027, 'Nháp') RETURNING id");
  await db.owner("INSERT INTO complexity_groups (catalog_id, level, max_points) VALUES ($1, 1, 100)", [draft!.id]);
  const [product] = await db.owner(
    "INSERT INTO products (catalog_id, level, task, output, points, is_standard) VALUES ($1, 1, 'Nháp', 'Văn bản', 5, true) RETURNING id",
    [draft!.id],
  );
  await assert.rejects(
    db.as(org.headA.caller, ASSIGN, [november, org.staffA1.id, product!.id, "Theo danh mục nháp", 1, "2026-11-20"]),
    /danh mục đã phê duyệt/,
  );
});

test("tasks outside the catalog take a set coefficient and supporting work counts hours", async () => {
  await assert.rejects(
    db.as(
      org.headA.caller,
      "INSERT INTO assignments (period_id, official_id, basis, title, output, quantity, due_on) VALUES ($1, $2, 'outside', 'Việc mới', 'Báo cáo', 1, '2026-11-25')",
      [november, org.staffA1.id],
    ),
    /null value in column "coefficient"/,
  );
  const [row] = await db.as(
    org.headA.caller,
    `INSERT INTO assignments (period_id, official_id, basis, title, output, hours, quantity, due_on)
     VALUES ($1, $2, 'hours', 'Tiếp công dân', 'Buổi tiếp', 3, 1, '2026-11-25') RETURNING coefficient::float`,
    [november, org.staffA1.id],
  );
  assert.equal(row!.coefficient, 1.5);
});

test("the due date must fall inside the period", async () => {
  await assert.rejects(
    db.as(org.headA.caller, ASSIGN, [november, org.staffA1.id, products[0], "Hạn tháng sau", 1, "2026-12-02"]),
    /nằm ngoài kỳ/,
  );
});

test("the terms of a task cannot change after it is assigned", async () => {
  const [row] = await db.as(org.headA.caller, ASSIGN, [november, org.staffA1.id, products[0], "Soạn công văn", 2, "2026-11-10"]);
  await assert.rejects(
    db.as(org.headA.caller, "UPDATE assignments SET coefficient = 9 WHERE id = $1", [row!.id]),
    /Không đổi được kỳ, người nhận/,
  );
  const [approved] = await db.as(
    org.headA.caller,
    "UPDATE assignments SET completed_quantity = 2, completed_on = '2026-11-09', approved_at = now() WHERE id = $1 RETURNING approved_by",
    [row!.id],
  );
  assert.equal(approved!.approved_by, org.headA.id);
  await assert.rejects(
    db.as(org.headA.caller, "UPDATE assignments SET quantity = 3 WHERE id = $1", [row!.id]),
    /việc đã duyệt kết quả/,
  );
  await assert.rejects(
    db.as(org.headA.caller, "UPDATE assignments SET delay_excuse = 'Mất điện' WHERE id = $1", [row!.id]),
    /ít nhất 20 ký tự/,
  );
});

test("only the evaluator assigns and each person sees what they may see", async () => {
  await assert.rejects(
    db.as(org.headA.caller, ASSIGN, [november, org.staffB1.id, products[0], "Giao sai phòng", 1, "2026-11-12"]),
    /row-level security/,
  );
  await assert.rejects(
    db.as(org.staffA1.caller, ASSIGN, [november, org.staffA2.id, products[0], "Tự giao", 1, "2026-11-12"]),
    /row-level security/,
  );
  await db.as(org.headB.caller, ASSIGN, [november, org.staffB1.id, products[0], "Việc phòng B", 1, "2026-11-12"]);
  const count = async (person: { caller: { sub: string; roles: string[] } }) => {
    const [row] = await db.as(person.caller, "SELECT count(*)::int AS n FROM assignments");
    return row!.n;
  };
  const [total] = await db.owner("SELECT count(*)::int AS n FROM assignments");
  const [own] = await db.owner("SELECT count(*)::int AS n FROM assignments WHERE official_id = $1", [org.staffA1.id]);
  assert.equal(await count(org.staffA1), own!.n);
  assert.equal(await count(org.headB), 1);
  assert.equal(await count(org.headA), Number(total!.n) - 1);
  assert.equal(await count(org.hr), total!.n);
});
