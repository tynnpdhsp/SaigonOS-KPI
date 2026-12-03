// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { type Api, missingForms, pdfRenderer, printForm, type Render } from "../scripts/sample/forms.ts";
import type { AnnualDocument, DocumentHeader, MonthlyDocument } from "../web/src/utils/officialForms.ts";

interface Call {
  username: string;
  name: string;
  body: Record<string, unknown>;
}

interface Stored {
  owner: string;
  name: string;
  content: Blob;
  users: string[];
  roles: string[];
}

const READERS = ["kpi.to-chuc-can-bo", "kpi.lanh-dao"];

const HEADER: DocumentHeader = {
  agency: "Sở Khoa học và Công nghệ tỉnh X",
  place: "X",
  official: { full_name: "Lưu Thị Phương Thảo", title: "Chuyên viên", unit: "Phòng Quản lý công nghệ và đổi mới sáng tạo" },
};

const MONTHLY: MonthlyDocument = {
  ...HEADER,
  version: 2,
  period: { kind: "month", number: 8, year: 2026 },
  sections: [
    {
      code: "I",
      title: "Nhóm tiêu chí về phẩm chất",
      items: [{ code: "1", title: "Phẩm chất chính trị, phẩm chất đạo đức, văn hóa thực thi công vụ", max: 5, self: 5, confirmed: 5, reason: null }],
    },
  ],
  general_points: 29.5,
  result_points: 56.5,
  total: 86,
  strengths: "Hoàn thành các sản phẩm được giao đúng hạn.",
  weaknesses: null,
  comment: "Đồng ý với kết quả tự đánh giá.",
  submitted_at: "2026-08-31T09:00:00Z",
  confirmed_at: "2026-09-02T02:00:00Z",
  evaluator: "Cao Minh Trí",
  share_with: ["u-ltpthao", "u-cmtri"],
  revision: { appeal: 4, reason: "Báo cáo chậm do phòng bạn gửi số liệu trễ", decided_at: "2026-09-10T03:30:00Z", decided_by: "Cao Minh Trí" },
};

const ANNUAL: AnnualDocument = {
  ...HEADER,
  version: 1,
  year: 2026,
  periods: [{ kind: "month", number: 1, total: 88, version: 1, absence: null }],
  average: 88,
  months: 1,
  self_level: "good",
  self_at: "2026-12-04T02:00:00Z",
  level: "good",
  handling: null,
  decision_number: "125/QĐ-SKHCN",
  decision_date: "2026-12-09",
  rater: "Lê Quang Thịnh",
  share_with: ["u-ltpthao", "u-lqthinh"],
  appeal: null,
};

let render: Render;

before(async () => {
  render = await pdfRenderer();
});

function fakeApi(replies: Record<string, (body: Record<string, unknown>) => unknown>): Api & { calls: Call[]; stored: Stored[] } {
  const calls: Call[] = [];
  const stored: Stored[] = [];
  return {
    calls,
    stored,
    async rpc<T>(username: string, name: string, body: Record<string, unknown>): Promise<T> {
      calls.push({ username, name, body });
      return replies[name]!(body) as T;
    },
    async store(owner: string, name: string, content: Blob, users: string[], roles: string[]): Promise<string> {
      stored.push({ owner, name, content, users, roles });
      return `file-${stored.length}`;
    },
  };
}

async function bytesOf(content: Blob): Promise<Buffer> {
  return Buffer.from(await content.arrayBuffer());
}

test("a monthly form is read, rendered with the Tinos font, shared like in the app and recorded for its version", async () => {
  const api = fakeApi({ monthly_document: () => MONTHLY, record_monthly_document: () => 41 });
  assert.equal(await printForm(api, render, { printer: "cmtri", period: 8, official: 21 }), 41);
  assert.deepEqual(
    api.calls.map((call) => [call.username, call.name, call.body]),
    [
      ["cmtri", "monthly_document", { period: 8, official: 21 }],
      ["cmtri", "record_monthly_document", { period: 8, official: 21, result_version: 2, file: "file-1" }],
    ],
  );
  const [file] = api.stored;
  assert.deepEqual([file!.owner, file!.name, file!.users, file!.roles], ["cmtri", "phieu-danh-gia-thang-8-2026-cong-chuc-21-ban-2.pdf", MONTHLY.share_with, READERS]);
  const bytes = await bytesOf(file!.content);
  assert.equal(file!.content.type, "application/pdf");
  assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  assert.ok(bytes.includes("Tinos-Bold"));
});

test("an annual form is printed by the person who decided and recorded for the latest decision", async () => {
  const api = fakeApi({ annual_document: () => ANNUAL, record_annual_document: () => 7 });
  assert.equal(await printForm(api, render, { printer: "lqthinh", official: 9, year: 2026 }), 7);
  assert.deepEqual(
    api.calls.map((call) => [call.username, call.name, call.body]),
    [
      ["lqthinh", "annual_document", { official: 9, year: 2026 }],
      ["lqthinh", "record_annual_document", { official: 9, year: 2026, rating_version: 1, file: "file-1" }],
    ],
  );
  const [file] = api.stored;
  assert.deepEqual([file!.owner, file!.name, file!.users, file!.roles], ["lqthinh", "phieu-xep-loai-nam-2026-cong-chuc-9.pdf", ANNUAL.share_with, READERS]);
  assert.equal((await bytesOf(file!.content)).subarray(0, 5).toString(), "%PDF-");
});

test("personnel staff list the missing forms of each closed month in order", async () => {
  const api = fakeApi({
    missing_documents: (body) => (body.period === 3 ? [{ official_id: 5, version: 1 }, { official_id: 6, version: 1 }] : [{ official_id: 5, version: 2 }]),
  });
  assert.deepEqual(await missingForms(api, "dtttam", [3, 4]), [
    { printer: "dtttam", period: 3, official: 5 },
    { printer: "dtttam", period: 3, official: 6 },
    { printer: "dtttam", period: 4, official: 5 },
  ]);
  assert.deepEqual(
    api.calls.map((call) => [call.username, call.name, call.body.period]),
    [
      ["dtttam", "missing_documents", 3],
      ["dtttam", "missing_documents", 4],
    ],
  );
});
