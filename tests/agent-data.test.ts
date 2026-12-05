// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { TestDatabase } from "./support/database.ts";
import { organization, type Organization } from "./support/fixtures.ts";

let db: TestDatabase;
let org: Organization;

const PROPOSAL = {
  groups: [
    { level: 1, max_points: 100, description: "Văn bản hành chính thông thường" },
    { level: 2, max_points: 200, description: "Báo cáo, hướng dẫn chuyên môn" },
  ],
  products: [
    { task: "Báo cáo định kỳ hằng tháng", detail: "Tổng hợp số liệu, lập báo cáo", output: "Báo cáo", level: 2, points: 41, is_standard: false, rows: [1, 2] },
    { task: "Soạn thảo văn bản hành chính thông thường", detail: "Soạn theo mẫu", output: "Công văn", level: 1, points: 5, is_standard: true, rows: [3] },
  ],
  note: "Xem lại dòng 3",
};

const CALL = ["assistant", "deepseek/deepseek-v4.1-flash-1017", "Fireworks", 880, 133, 0.0002, 1900, ["diem_thang"], "ok", null];

async function draft(year: number): Promise<number> {
  const [row] = await db.as(org.hr.caller, "INSERT INTO catalogs (year, name) VALUES ($1, $2) RETURNING id", [year, `Danh mục sản phẩm năm ${year}`]);
  return Number(row!.id);
}

async function save(catalog: number, content: unknown = PROPOSAL, caller = org.hr.caller): Promise<number> {
  const [row] = await db.as(caller, "SELECT save_catalog_proposal($1, 'deepseek/deepseek-v4.1-flash-1017', 3, $2::jsonb) AS id", [
    catalog,
    JSON.stringify(content),
  ]);
  return Number(row!.id);
}

before(async () => {
  db = await TestDatabase.create();
  org = await organization(db);
});

after(async () => {
  await db.drop();
});

test("the agent starts on with an open model that keeps no data and everyone can read the setting", async () => {
  const rows = await db.as(org.staffA1.caller, "SELECT enabled, model FROM agent_settings");
  assert.deepEqual(rows, [{ enabled: true, model: "deepseek/deepseek-v4.1-flash-1017" }]);
});

test("only personnel and leaders switch the agent and no free model is accepted", async () => {
  await assert.rejects(db.as(org.staffA1.caller, "SELECT set_agent(false, NULL)"), /Chỉ tổ chức cán bộ và lãnh đạo/);
  await assert.rejects(db.as(org.hr.caller, "SELECT set_agent(true, 'meta-llama/llama-3.3-70b-instruct:free')"), /miễn phí/);
  await assert.rejects(db.as(org.hr.caller, "SELECT set_agent(true, 'gpt-4o')"), /nhà phát triển\/tên model/);
  await assert.rejects(db.owner("UPDATE agent_settings SET model = 'qwen/qwen3-14b:free'"), /agent_settings_model_check/);
  await db.as(org.hr.caller, "SELECT set_agent(false, NULL)");
  assert.deepEqual(await db.as(org.staffA1.caller, "SELECT enabled, model FROM agent_settings"), [
    { enabled: false, model: "deepseek/deepseek-v4.1-flash-1017" },
  ]);
  await db.as(org.director.caller, "SELECT set_agent(true, 'openai/gpt-oss-120b')");
  const [row] = await db.owner("SELECT enabled, model, updated_by FROM agent_settings");
  assert.deepEqual(row, { enabled: true, model: "openai/gpt-oss-120b", updated_by: org.director.id });
  await db.as(org.director.caller, "SELECT set_agent(true, 'deepseek/deepseek-v4.1-flash-1017')");
});

test("each call to the AI service is kept for the caller, and only personnel and leaders see everyone's calls", async () => {
  const record = "SELECT record_agent_call($1, $2, $3, $4, $5, $6, $7, $8::text[], $9, $10) AS id";
  await db.as(org.staffA1.caller, record, CALL);
  await db.as(org.staffA2.caller, record, ["assistant", "deepseek/deepseek-v4.1-flash-1017", null, null, null, null, 300, [], "error", "Máy chủ AI trả lỗi 502"]);
  const own = await db.as(org.staffA1.caller, "SELECT caller_id, tools, status FROM agent_calls");
  assert.deepEqual(own, [{ caller_id: org.staffA1.id, tools: ["diem_thang"], status: "ok" }]);
  assert.equal((await db.as(org.hr.caller, "SELECT id FROM agent_calls")).length, 2);
  assert.equal((await db.as(org.deputyDirector.caller, "SELECT id FROM agent_calls")).length, 2);
  await assert.rejects(db.as(org.staffA1.caller, record, ["assistant", "m/x", null, null, null, null, 10, [], "error", null]), /agent_calls_check/);
  await assert.rejects(db.owner("UPDATE agent_calls SET cost = 0"), /chỉ cho phép thêm dòng/);
  await assert.rejects(db.as({ sub: "u-outside", roles: ["kpi.cong-chuc"] }, record, CALL), /danh sách của cơ quan/);
});

test("a proposal of the agent is only a draft that personnel save and check before it reaches the catalog", async () => {
  const catalog = await draft(2027);
  await assert.rejects(save(catalog, PROPOSAL, org.staffA1.caller), /Chỉ tổ chức cán bộ/);
  await assert.rejects(save(catalog, { ...PROPOSAL, products: PROPOSAL.products.map((p) => ({ ...p, is_standard: false })) }), /đúng một sản phẩm chuẩn/);
  await assert.rejects(save(catalog, { ...PROPOSAL, products: [{ ...PROPOSAL.products[0], points: 250 }, PROPOSAL.products[1]] }), /vượt khung/);
  await assert.rejects(save(catalog, { ...PROPOSAL, products: [{ ...PROPOSAL.products[0], level: 3 }, PROPOSAL.products[1]] }), /không thuộc nhóm nào/);
  const six = Array.from({ length: 6 }, (_, i) => ({ level: i + 1, max_points: 100 * (i + 1) }));
  await assert.rejects(save(catalog, { ...PROPOSAL, groups: six }), /từ 1 đến 5 nhóm/);
  await assert.rejects(save(catalog, { groups: PROPOSAL.groups, products: [] }), /ít nhất một sản phẩm/);
  const proposal = await save(catalog);
  assert.deepEqual(await db.as(org.staffA1.caller, "SELECT id FROM agent_proposals"), []);
  assert.deepEqual(await db.as(org.hr.caller, "SELECT count(*)::int AS products FROM products WHERE catalog_id = $1", [catalog]), [{ products: 0 }]);
  const [audit] = await db.superuser("SELECT count(*)::int AS rows FROM core.audit_log WHERE table_name = 'agent_proposals'");
  assert.equal(audit!.rows, 1);
});

test("applying a proposal fills the draft catalog with the usual checks, once", async () => {
  const catalog = await draft(2028);
  const proposal = await save(catalog);
  await assert.rejects(db.as(org.staffA1.caller, "SELECT apply_catalog_proposal($1)", [proposal]), /Không có đề xuất/);
  const [applied] = await db.as(org.hr.caller, "SELECT apply_catalog_proposal($1) AS imported", [proposal]);
  assert.equal(applied!.imported, 2);
  const products = await db.as(
    org.hr.caller,
    "SELECT level, task, points::float, is_standard, coefficient::float FROM catalog_products WHERE catalog_id = $1 ORDER BY level, id",
    [catalog],
  );
  assert.deepEqual(products, [
    { level: 1, task: "Soạn thảo văn bản hành chính thông thường", points: 5, is_standard: true, coefficient: 1 },
    { level: 2, task: "Báo cáo định kỳ hằng tháng", points: 41, is_standard: false, coefficient: 8.2 },
  ]);
  const [row] = await db.owner("SELECT applied_by FROM agent_proposals WHERE id = $1", [proposal]);
  assert.equal(row!.applied_by, org.hr.id);
  await assert.rejects(db.as(org.hr.caller, "SELECT apply_catalog_proposal($1)", [proposal]), /đã được đưa vào danh mục nháp/);
});
