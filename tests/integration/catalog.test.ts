// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { catalogTemplate, readCatalogFile } from "../../web/src/utils/catalogFile.ts";
import { api, notices, rpc, type Session, sessions } from "./support/flow.ts";
import { KeycloakAdmin, psql } from "./support/stack.ts";

const NAMES = ["dtttam", "hmdat", "lqthinh", "ltpthao"];
const YEAR = 2028;
const REASON = "Danh mục còn thiếu sản phẩm thẩm định đề tài khoa học và công nghệ cấp tỉnh ở nhóm 3, cần bổ sung rồi trình lại.";

const admin = new KeycloakAdmin();
let people = new Map<string, Session>();
let catalog = 0;
let issuing = 0;

function who(name: string): Session {
  return people.get(name)!;
}

function status(): string {
  return psql(`SELECT status FROM kpi.catalogs WHERE id = ${catalog}`);
}

async function setPoints(points: number, wanted: number): Promise<string> {
  const reply = await api(who("dtttam"), "PATCH", `products?id=eq.${issuing}`, { points });
  assert.equal(reply.status, wanted, reply.body);
  return reply.body;
}

before(async () => {
  people = await sessions(admin, NAMES);
});

test("personnel staff import the template file into a draft and issuing a document gets the coefficient 0.6", async () => {
  const name = `Danh mục sản phẩm năm ${YEAR}`;
  const refused = await api(who("ltpthao"), "POST", "catalogs", { year: YEAR, name });
  assert.equal(refused.status, 403, refused.body);
  const created = await api(who("dtttam"), "POST", "catalogs", { year: YEAR, name });
  assert.equal(created.status, 201, created.body);
  catalog = Number((created.json() as { id: number }[])[0]!.id);
  const file = await readCatalogFile(await (await catalogTemplate()).arrayBuffer());
  assert.deepEqual(file.errors, []);
  const imported = await rpc(who("dtttam"), "import_catalog", { catalog, groups: file.groups, products: file.products });
  assert.equal(imported.json(), file.products.length);
  const products = (await api(who("dtttam"), "GET", `catalog_products?catalog_id=eq.${catalog}`)).json() as {
    id: number;
    task: string;
    coefficient: number;
    is_standard: boolean;
  }[];
  assert.equal(products.length, file.products.length);
  assert.deepEqual(
    products.filter((product) => product.is_standard).map((product) => product.task),
    ["Soạn thảo văn bản hành chính đơn giản"],
  );
  const product = products.find((item) => item.task === "Phát hành văn bản")!;
  assert.equal(Number(product.coefficient), 0.6);
  issuing = product.id;
});

test("the head of the managing body returns the catalog with a reason, then approves it and nobody can change it", async () => {
  assert.ok(catalog > 0 && issuing > 0);
  const hr = who("dtttam");
  const chair = who("hmdat");
  const leader = who("lqthinh");
  await rpc(leader, "submit_catalog", { catalog }, 403);
  await rpc(hr, "submit_catalog", { catalog }, 204);
  assert.equal(status(), "submitted");
  assert.equal(notices(chair, `catalog:${catalog}:%`), 1);
  assert.match(await setPoints(4, 400), /đang chờ phê duyệt nên không sửa được/);
  await rpc(leader, "approve_catalog", { catalog }, 403);
  const short = await rpc(chair, "return_catalog", { catalog, reason: "Thiếu sản phẩm" }, 400);
  assert.match(short.body, /ít nhất 50 ký tự/);
  await rpc(chair, "return_catalog", { catalog, reason: REASON }, 204);
  assert.equal(status(), "draft");
  assert.equal(notices(hr, `catalog:${catalog}:%`), 1);
  await setPoints(4, 200);
  await rpc(hr, "submit_catalog", { catalog }, 204);
  await rpc(chair, "approve_catalog", { catalog }, 204);
  assert.equal(status(), "approved");
  assert.equal(notices(hr, `catalog:${catalog}:%`), 2);
  assert.match(await setPoints(3, 400), /đã được phê duyệt nên không sửa được/);
  const [product] = (await api(hr, "GET", `catalog_products?id=eq.${issuing}`)).json() as { coefficient: number }[];
  assert.equal(Number(product!.coefficient), 0.8);
  const reviews = (await api(who("ltpthao"), "GET", `catalog_reviews?catalog_id=eq.${catalog}&order=id`)).json() as { action: string; reason: string | null }[];
  assert.deepEqual(
    reviews.map((review) => [review.action, review.reason]),
    [
      ["submit", null],
      ["return", REASON],
      ["submit", null],
      ["approve", null],
    ],
  );
});
