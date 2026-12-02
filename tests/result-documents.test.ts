// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { after, before, test } from "node:test";
import { TestDatabase } from "./support/database.ts";
import { organization, type Organization, type Person } from "./support/fixtures.ts";
import { annualForm, monthlyForm, type AnnualDocument, type MonthlyDocument } from "../web/src/utils/officialForms.ts";
import { closeMonths, decideYear, openAppeal } from "./support/results.ts";
import { general, period } from "./support/work.ts";

let db: TestDatabase;
let org: Organization;
let october: number;
const YEAR = 2025;
const ADJUST = "Chưa hoàn thành đúng hạn hai văn bản do chưa chủ động phối hợp với phòng liên quan trong tháng";
const ANSWER = "Văn bản thứ hai chậm do phòng liên quan gửi số liệu trễ, nên điều chỉnh điểm tiêu chí kết quả của tháng";

async function upload(owner: string, overrides: { type?: string; status?: string } = {}): Promise<{ id: string; sha256: string }> {
  const sha256 = createHash("sha256").update(`${owner}-${Math.random()}`).digest("hex");
  const [row] = await db.superuser(
    "INSERT INTO core.files (owner, name, type, size, sha256, status) VALUES ($1, 'phieu.pdf', $2, 2048, $3, $4) RETURNING id::text",
    [owner, overrides.type ?? "application/pdf", sha256, overrides.status ?? "clean"],
  );
  return { id: String(row!.id), sha256 };
}

async function closeWithForm(number: number, people: Person[]): Promise<number> {
  const id = await period(db, number, YEAR);
  await general(db, id, org.staffA1.id, { "II.2": 2 });
  await db.owner(
    "UPDATE general_scores SET self_score = 2.5, adjust_reason = $3 WHERE period_id = $1 AND official_id = $2 AND criterion = 'II.2'",
    [id, org.staffA1.id, ADJUST],
  );
  await db.owner(
    `UPDATE monthly_forms SET submitted_at = '2025-10-31 16:20+07', reviewer_comment = 'Hoàn thành tốt công việc được giao',
        confirmed_at = '2025-11-03 09:05+07', confirmed_by = $3
     WHERE period_id = $1 AND official_id = $2`,
    [id, org.staffA1.id, org.headA.id],
  );
  const statements: [string, unknown[]][] = [[`SET LOCAL kpi.closing = '${id}'`, []]];
  for (const person of people) {
    const general = person.id === org.staffA1.id ? 29.5 : 28;
    statements.push([
      `INSERT INTO period_results (period_id, official_id, unit_id, role, absent, assigned, completed, on_time, quality,
           result_points, general_points, total, score_level)
       SELECT $1, id, unit_id, role, false, 1, 1, 1, 1, 80 - $3::numeric, $3, 80, score_level(80, current_config())
       FROM officials WHERE id = $2`,
      [id, person.id, general],
    ]);
  }
  statements.push(["UPDATE periods SET status = 'closed', closed_at = now(), config_version_id = 1 WHERE id = $1", [id]]);
  await db.ownerTransaction(statements);
  return id;
}

before(async () => {
  db = await TestDatabase.create();
  org = await organization(db);
  await db.owner("UPDATE officials SET started_on = '2020-01-01'");
  await db.owner("UPDATE units SET place = 'X' WHERE id = $1", [org.agency]);
  const everyone = [org.director, org.deputyDirector, org.headA, org.deputyA, org.staffA1, org.staffA2, org.headB, org.staffB1, org.hr];
  await closeMonths(db, YEAR, [5, 6, 7, 8, 9], new Map(everyone.map((person) => [person.id, 80])));
  october = await closeWithForm(10, everyone);
});

after(async () => {
  await db.drop();
});

test("the monthly document carries every part of form 01 for the people who may see it", async () => {
  const [row] = await db.as(org.hr.caller, "SELECT monthly_document($1, $2) AS data", [october, org.staffA1.id]);
  const data = row!.data as Record<string, unknown>;
  assert.equal(data.agency, "Sở thử nghiệm");
  assert.equal(data.parent, "Ủy ban thử nghiệm");
  assert.equal(data.place, "X");
  assert.deepEqual(data.official, { full_name: "Chuyên viên A1", title: "Chuyên viên", unit: "Phòng PA" });
  assert.deepEqual(data.period, { kind: "month", number: 10, year: YEAR });
  assert.equal(data.version, 1);
  const sections = data.sections as { code: string; items: { code: string; max: number; self: number; confirmed: number; reason: string | null }[] }[];
  assert.deepEqual(
    sections.map((section) => [section.code, section.items.map((item) => item.code).join(",")]),
    [
      ["I", "1,2"],
      ["II", "1,2,3,4"],
      ["III", "1,2,3,4"],
    ],
  );
  assert.deepEqual(sections[1]!.items[1], {
    code: "2",
    title: "Khả năng đáp ứng yêu cầu thực thi nhiệm vụ được giao thường xuyên, đột xuất",
    max: 2.5,
    self: 2.5,
    confirmed: 2,
    reason: ADJUST,
  });
  assert.deepEqual([data.general_points, data.result_points, data.total], [29.5, 50.5, 80]);
  assert.equal(data.strengths, "Hoàn thành công việc được giao");
  assert.equal(data.comment, "Hoàn thành tốt công việc được giao");
  assert.equal(data.evaluator, "Trưởng phòng A");
  assert.deepEqual(data.share_with, ["u-headA", "u-staffA1"]);
  assert.equal(data.revision, null);
  assert.equal(monthlyForm(data as unknown as MonthlyDocument).info?.title, "Phiếu theo dõi, đánh giá công chức tháng 10 năm 2025 - Chuyên viên A1");
  const [own] = await db.as(org.staffA1.caller, "SELECT monthly_document($1, $2) ->> 'total' AS total", [october, org.staffA1.id]);
  assert.equal(own!.total, "80");
  await assert.rejects(db.as(org.staffB1.caller, "SELECT monthly_document($1, $2)", [october, org.staffA1.id]), /Không có phiếu tháng/);
});

test("recording a printed form keeps the hash of the core in the audit log and only once per version", async () => {
  const pdf = await upload("u-hr");
  const record = "SELECT record_monthly_document($1, $2, $3, $4::uuid) AS id";
  await assert.rejects(db.as(org.staffA1.caller, record, [october, org.staffA1.id, 1, pdf.id]), /Chỉ tổ chức cán bộ/);
  await assert.rejects(db.as(org.hr.caller, record, [october, org.staffA1.id, 2, pdf.id]), /phiên bản 1/);
  const hidden = await upload("u-headA");
  await assert.rejects(db.as(org.hr.caller, record, [october, org.staffA1.id, 1, hidden.id]), /Không tìm thấy file PDF/);
  await db.superuser("INSERT INTO core.file_shares (file_id, kind, target) VALUES ($1, 'role', 'kpi.to-chuc-can-bo')", [hidden.id]);
  for (const [file, pattern] of [
    [hidden, /không do bạn tải lên/],
    [await upload("u-hr", { type: "image/png" }), /file PDF/],
    [await upload("u-hr", { status: "pending_scan" }), /chưa quét mã độc/],
  ] as const) {
    await assert.rejects(db.as(org.hr.caller, record, [october, org.staffA1.id, 1, file.id]), pattern);
  }
  const [missingBefore] = await db.as(org.hr.caller, "SELECT count(*)::int AS n FROM missing_documents($1)", [october]);
  const [created] = await db.as(org.hr.caller, record, [october, org.staffA1.id, 1, pdf.id]);
  const [stored] = await db.owner("SELECT sha256, version, created_by FROM result_documents WHERE id = $1", [created!.id]);
  assert.deepEqual(stored, { sha256: pdf.sha256, version: 1, created_by: org.hr.id });
  const [audit] = await db.superuser(
    "SELECT new_row ->> 'sha256' AS sha256, actor FROM core.audit_log WHERE table_name = 'result_documents' AND (new_row ->> 'id')::int = $1",
    [created!.id],
  );
  assert.deepEqual(audit, { sha256: pdf.sha256, actor: "u-hr" });
  await assert.rejects(db.as(org.hr.caller, record, [october, org.staffA1.id, 1, (await upload("u-hr")).id]), /đã được in/);
  const missing = await db.as(org.hr.caller, "SELECT official_id FROM missing_documents($1)", [october]);
  assert.equal(missing.length, Number(missingBefore!.n) - 1);
  assert.ok(!missing.some((row) => row.official_id === org.staffA1.id));
  assert.deepEqual(await db.as(org.staffA1.caller, "SELECT * FROM missing_documents($1)", [october]), []);
  const seen = await db.as(org.staffB1.caller, "SELECT id FROM result_documents WHERE official_id = $1", [org.staffA1.id]);
  assert.deepEqual(seen, []);
  await assert.rejects(db.owner("DELETE FROM result_documents WHERE id = $1", [created!.id]), /chỉ cho phép thêm dòng/);
});

test("an accepted appeal needs a new form and the person who resolved it may print it", async () => {
  const appeal = await openAppeal(db, "u-staffA1", org.staffA1.id, { period: october });
  await db.as(org.headA.caller, "SELECT decide_appeal($1, true, $2, 29.5, 55.5)", [appeal, ANSWER]);
  const missing = await db.as(org.hr.caller, "SELECT official_id, version FROM missing_documents($1)", [october]);
  assert.deepEqual(
    missing.filter((row) => row.official_id === org.staffA1.id),
    [{ official_id: org.staffA1.id, version: 2 }],
  );
  const [row] = await db.as(org.headA.caller, "SELECT monthly_document($1, $2) AS data", [october, org.staffA1.id]);
  const data = row!.data as { version: number; total: number; revision: { appeal: number; reason: string; decided_by: string } };
  assert.equal(data.version, 2);
  assert.equal(data.total, 85);
  assert.deepEqual([data.revision.appeal, data.revision.reason, data.revision.decided_by], [appeal, ANSWER, "Trưởng phòng A"]);
  await assert.rejects(
    db.as(org.headB.caller, "SELECT record_monthly_document($1, $2, 2, $3::uuid)", [october, org.staffA1.id, (await upload("u-headB")).id]),
    /Chỉ tổ chức cán bộ hoặc người giải quyết kiến nghị/,
  );
  await db.as(org.headA.caller, "SELECT record_monthly_document($1, $2, 2, $3::uuid)", [october, org.staffA1.id, (await upload("u-headA")).id]);
  const versions = await db.as(org.staffA1.caller, "SELECT version FROM result_documents WHERE official_id = $1 AND kind = 'monthly' ORDER BY version", [
    org.staffA1.id,
  ]);
  assert.deepEqual(
    versions.map((item) => item.version),
    [1, 2],
  );
});

test("the annual document lists the closed months and the decision of the rater", async () => {
  await assert.rejects(db.as(org.director.caller, "SELECT annual_document($1, $2)", [org.staffA2.id, YEAR]), /Chưa có quyết định xếp loại/);
  await decideYear(db, org.staffA2.id, YEAR, "good", org.director.id);
  await db.owner("INSERT INTO absences (official_id, year, month, reason) VALUES ($1, $2, 4, 'sick')", [org.staffA2.id, YEAR]);
  const [row] = await db.as(org.director.caller, "SELECT annual_document($1, $2) AS data", [org.staffA2.id, YEAR]);
  const data = row!.data as Record<string, unknown>;
  assert.deepEqual(
    (data.periods as { number: number; total: number }[]).map((item) => [item.number, item.total]),
    [5, 6, 7, 8, 9, 10].map((month) => [month, 80]),
  );
  assert.deepEqual(
    [data.year, data.version, data.level, data.decision_number, data.decision_date, data.rater, data.self_level],
    [YEAR, 1, "good", "15/QĐ-SKHCN", `${YEAR}-12-10`, "Giám đốc", null],
  );
  assert.deepEqual(data.share_with, ["u-director", "u-staffA2"]);
  assert.equal(annualForm(data as unknown as AnnualDocument).info?.title, `Phiếu xếp loại chất lượng công chức năm ${YEAR} - Chuyên viên A2`);
  assert.equal(Number(data.average), 80);
  const record = "SELECT record_annual_document($1, $2, $3, $4::uuid) AS id";
  await assert.rejects(db.as(org.headA.caller, record, [org.staffA2.id, YEAR, 1, (await upload("u-headA")).id]), /Chỉ người quyết định xếp loại/);
  await db.as(org.director.caller, record, [org.staffA2.id, YEAR, 1, (await upload("u-director")).id]);
  await assert.rejects(db.as(org.hr.caller, record, [org.staffA2.id, YEAR, 1, (await upload("u-hr")).id]), /đã được in/);
  const [own] = await db.as(org.staffA2.caller, "SELECT count(*)::int AS n FROM result_documents WHERE kind = 'annual'");
  assert.equal(own!.n, 1);
});
