// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

interface Rule {
  methods?: string[];
  paths?: string[];
  roles: string[];
}

interface Manifest {
  name: string;
  version: string;
  ui?: string;
  roles: { name: string; description: string }[];
  access: Rule[];
}

function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(new URL(`../${file}`, import.meta.url), "utf8")) as T;
}

const manifest = readJson<Manifest>("saigonos-app.json");
const pkg = readJson<{ version: string }>("package.json");
const ROLES = ["kpi.cong-chuc", "kpi.truong-phong", "kpi.to-chuc-can-bo", "kpi.lanh-dao", "kpi.cap-tren"];

test("manifest names the app kpi with the package version", () => {
  assert.equal(manifest.name, "kpi");
  assert.equal(manifest.version, pkg.version);
});

test("manifest serves the ui folder that vite builds for the app address", () => {
  const config = readFileSync(new URL("../vite.config.ts", import.meta.url), "utf8");
  assert.equal(manifest.ui, "ui");
  assert.match(config, /base: "\/apps\/kpi\/"/);
  assert.match(config, /outDir: "\.\.\/ui"/);
  assert.match(config, /license: \{ fileName: "licenses\.md" \}/);
});

test("manifest declares the five roles of the app", () => {
  assert.deepEqual(
    manifest.roles.map((role) => role.name),
    ROLES,
  );
});

test("every api call needs one of the roles of the app", () => {
  const gate = manifest.access.find((rule) => !rule.methods && !rule.paths);
  assert.deepEqual(gate?.roles, ROLES);
});

test("rules for single endpoints name only declared roles", () => {
  for (const rule of manifest.access) {
    assert.ok(rule.roles.every((role) => ROLES.includes(role)), JSON.stringify(rule));
  }
  const closing = manifest.access.find((rule) => rule.paths?.includes("/rpc/close_period"));
  assert.deepEqual(closing?.roles, ["kpi.to-chuc-can-bo"]);
  assert.deepEqual(closing?.paths, ["/rpc/close_period", "/rpc/close_blockers", "/rpc/missing_documents"]);
  const dashboard = manifest.access.find((rule) => rule.paths?.includes("/rpc/dashboard_*"));
  assert.deepEqual(dashboard?.roles, ["kpi.to-chuc-can-bo", "kpi.lanh-dao"]);
  const progress = manifest.access.find((rule) => rule.paths?.includes("/rpc/leading_indicators"));
  assert.deepEqual(progress?.roles, ["kpi.truong-phong", "kpi.to-chuc-can-bo", "kpi.lanh-dao"]);
});

test("only evaluators write tasks or decide on submissions through the api", () => {
  const evaluators = ["kpi.truong-phong", "kpi.lanh-dao", "kpi.cap-tren"];
  const tasks = manifest.access.find((rule) => rule.paths?.includes("/assignments"));
  assert.deepEqual(tasks?.roles, evaluators);
  const reviews = manifest.access.find((rule) => rule.paths?.includes("/rpc/review_assignment"));
  assert.deepEqual(reviews?.paths, ["/rpc/review_assignment", "/rpc/handle_unable", "/rpc/decide_request"]);
  assert.deepEqual(reviews?.roles, evaluators);
  assert.ok(manifest.access.length <= 20);
  for (const rule of manifest.access) {
    assert.ok(JSON.stringify(rule).length <= 256, JSON.stringify(rule));
  }
});

test("only the agency head and the head of the managing body post annual decisions", () => {
  const decisions = manifest.access.find((rule) => rule.paths?.includes("/annual_ratings"));
  assert.deepEqual(decisions, { methods: ["POST"], paths: ["/annual_ratings"], roles: ["kpi.lanh-dao", "kpi.cap-tren"] });
});

test("only evaluators and raters answer appeals, and decisions on appeals reach the lake in the month they are made", () => {
  const appeals = manifest.access.find((rule) => rule.paths?.includes("/rpc/decide_appeal"));
  assert.deepEqual(appeals, { methods: ["POST"], paths: ["/rpc/decide_appeal"], roles: ["kpi.truong-phong", "kpi.lanh-dao", "kpi.cap-tren"] });
  const snapshots = (manifest as unknown as { snapshots: { view: string; column: string }[] }).snapshots;
  assert.deepEqual(
    snapshots.map((item) => [item.view, item.column]),
    [
      ["period_snapshot", "period_end"],
      ["revision_snapshot", "decided_at"],
    ],
  );
});

test("only personnel change draft catalogs and only the head of the managing body approves them", () => {
  const drafts = manifest.access.find((rule) => rule.paths?.includes("/catalogs"));
  assert.deepEqual(drafts?.roles, ["kpi.to-chuc-can-bo"]);
  assert.deepEqual(drafts?.methods, ["POST", "PATCH", "PUT", "DELETE"]);
  assert.deepEqual(drafts?.paths, ["/catalogs", "/complexity_groups", "/products", "/rpc/import_catalog", "/rpc/choose_standard", "/rpc/submit_catalog"]);
  const reviews = manifest.access.find((rule) => rule.paths?.includes("/rpc/approve_catalog"));
  assert.deepEqual(reviews, { methods: ["POST"], paths: ["/rpc/approve_catalog", "/rpc/return_catalog"], roles: ["kpi.cap-tren"] });
});

test("the agent reaches only the chat and key paths of the AI service, with a key named by the core rule", () => {
  const services = (manifest as unknown as { services: { name: string; url: string; key: string; calls: { method: string; path: string }[]; limit: number }[] })
    .services;
  assert.equal(services.length, 1);
  assert.equal(services[0]!.name, "ai");
  assert.equal(services[0]!.url, "https://openrouter.ai/api/v1");
  assert.match(services[0]!.key, /^KPI_[A-Z0-9_]+$/);
  assert.deepEqual(services[0]!.calls, [
    { method: "POST", path: "/chat/completions" },
    { method: "GET", path: "/key" },
  ]);
  assert.ok(services[0]!.limit <= 60);
});

test("only personnel and leaders switch the agent and only personnel save or apply its catalog proposals", () => {
  const settings = manifest.access.find((rule) => rule.paths?.includes("/rpc/set_agent"));
  assert.deepEqual(settings, { methods: ["POST"], paths: ["/rpc/set_agent"], roles: ["kpi.to-chuc-can-bo", "kpi.lanh-dao"] });
  const proposals = manifest.access.find((rule) => rule.paths?.includes("/rpc/save_catalog_proposal"));
  assert.deepEqual(proposals, { methods: ["POST"], paths: ["/rpc/save_catalog_proposal", "/rpc/apply_catalog_proposal"], roles: ["kpi.to-chuc-can-bo"] });
});
