// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { api, core, fileHash, notices, rpc, type Session, sessions, storeForm } from "./support/flow.ts";
import { KeycloakAdmin, psql } from "./support/stack.ts";

const NAMES = ["ltpthao", "tbnam", "katuan", "lqthinh"];
const DECISION = "140/QĐ-SKHCN";

const admin = new KeycloakAdmin();
let people = new Map<string, Session>();
let october = 0;

function who(name: string): Session {
  return people.get(name)!;
}

before(async () => {
  people = await sessions(admin, NAMES);
  october = Number(psql("SELECT id FROM kpi.periods WHERE kind = 'month' AND year = 2026 AND number = 10 AND status = 'closed'"));
  assert.ok(october > 0);
});

test("every result of a closed month in the sample data has one Form 01 file whose hash is the one in the audit log", () => {
  assert.equal(
    psql(`SELECT count(*) FROM kpi.result_documents WHERE kind = 'monthly' AND period_id = ${october} AND version = 1`),
    psql(`SELECT count(*) FROM kpi.period_results WHERE period_id = ${october} AND total IS NOT NULL`),
  );
  assert.equal(
    psql(
      `SELECT count(*) FROM kpi.result_documents AS document
       JOIN core.files ON files.id = document.file_id
       LEFT JOIN core.audit_log AS audit ON audit.table_schema = 'kpi' AND audit.table_name = 'result_documents'
           AND audit.new_row ->> 'file_id' = document.file_id::text
       WHERE document.sha256 IS DISTINCT FROM files.sha256 OR document.sha256 IS DISTINCT FROM audit.new_row ->> 'sha256'`,
    ),
    "0",
  );
});

test("a civil servant lists and downloads only their own forms", async () => {
  const staff = who("ltpthao");
  const listed = (await api(staff, "GET", `result_documents?kind=eq.monthly&period_id=eq.${october}`)).json() as { official_id: number; file_id: string }[];
  assert.deepEqual(
    listed.map((item) => item.official_id),
    [staff.official],
  );
  assert.equal(await fileHash(staff, listed[0]!.file_id), psql(`SELECT sha256 FROM core.files WHERE id = '${listed[0]!.file_id}'`));
  const other = psql(`SELECT file_id FROM kpi.result_documents WHERE kind = 'monthly' AND period_id = ${october} AND official_id = ${who("tbnam").official} AND version = 1`);
  assert.equal((await core(staff, "GET", `files/${other}`)).status, 404);
  assert.equal((await core(staff, "POST", `files/${other}/download-url`)).status, 404);
});

test("an excellent rating above the share of Article 20 is refused, and a good rating prints Form 02 for the official", async () => {
  const director = who("lqthinh");
  const staff = who("katuan");
  const decision = { official_id: staff.official, year: 2026, decision_number: DECISION, decision_date: psql("SELECT current_date::text") };
  const refused = await api(director, "POST", "annual_ratings", { ...decision, level: "excellent" });
  assert.equal(refused.status, 400, refused.body);
  assert.match(refused.body, /đã có \d+ người hoàn thành xuất sắc nhiệm vụ, tối đa là \d+ người theo tỷ lệ ở khoản 5 Điều 20/);
  const decided = await api(director, "POST", "annual_ratings", { ...decision, level: "good" });
  assert.equal(decided.status, 201, decided.body);
  assert.equal(notices(staff, "annual:2026:%"), 1);
  const data = (await rpc(director, "annual_document", { official: staff.official, year: 2026 })).json() as { version: number; share_with: string[] };
  const file = await storeForm(director, `phieu-xep-loai-${staff.official}.pdf`, data.share_with);
  await rpc(director, "record_annual_document", { official: staff.official, year: 2026, rating_version: data.version, file });
  assert.equal(await fileHash(staff, file), psql(`SELECT sha256 FROM kpi.result_documents WHERE kind = 'annual' AND file_id = '${file}'`));
  assert.equal((await core(who("ltpthao"), "POST", `files/${file}/download-url`)).status, 404);
});

test("the published list of annual ratings shows the decision to every civil servant without any score", async () => {
  const reply = await api(who("ltpthao"), "GET", "rpc/published_ratings?year=2026");
  assert.equal(reply.status, 200, reply.body);
  const row = (reply.json() as Record<string, unknown>[]).find((item) => item.official_id === who("katuan").official)!;
  assert.deepEqual(Object.keys(row).sort(), ["decision_date", "decision_number", "full_name", "level", "official_id", "title", "unit_name"]);
  assert.deepEqual([row.level, row.decision_number], ["good", DECISION]);
});
