// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { before, test } from "node:test";
import { Centrifuge } from "centrifuge";
import { api, complete, core, reaches, review, rpc, type Session, sessions, task } from "./support/flow.ts";
import { BASE, eventually, HOME, KeycloakAdmin, psql } from "./support/stack.ts";

const NAMES = ["ltpthao", "cmtri", "dtttam", "lqthinh", "hmdat"];
const REASON = "Còn để một báo cáo của Sở gửi Ủy ban nhân dân tỉnh chậm so với yêu cầu, cần rút kinh nghiệm";
const UNITY = "Trong tháng còn để xảy ra ý kiến trái chiều kéo dài giữa hai phòng khi phân công nhiệm vụ";
const SERVER_TIME = "2026-01-01T00:00:00Z";

const admin = new KeycloakAdmin();
let people = new Map<string, Session>();
let november = 0;
let december = 0;
let fresh = false;

function who(name: string): Session {
  return people.get(name)!;
}

function month(number: number): number {
  return Number(psql(`SELECT id FROM kpi.periods WHERE kind = 'month' AND year = 2026 AND number = ${number}`));
}

function lake(): string {
  const result = spawnSync("saigonos", ["lake", "run", "--home", HOME], { encoding: "utf8" });
  return `mã thoát ${result.status}\n${result.stdout}\n${result.stderr}`;
}

function snapshots(): string[] {
  return psql("SELECT period FROM core.lineage WHERE kind = 'file' AND job = 'snapshot' AND app = 'kpi' ORDER BY period")
    .split("\n")
    .filter((line) => line !== "");
}

async function patch(user: Session, path: string, body: Record<string, unknown>, status = 200): Promise<string> {
  const reply = await api(user, "PATCH", path, body);
  assert.equal(reply.status, status, reply.body);
  return reply.body;
}

before(async () => {
  people = await sessions(admin, NAMES);
  november = month(11);
  december = month(12);
  assert.ok(november > 0 && december > 0);
});

test("saigonos lake run keeps a month out of the data lake until the app closes it", (t) => {
  if (snapshots().includes("2026-11")) {
    t.skip("hồ dữ liệu đã có file tháng 11/2026 từ lần cài đặt trước, file trong hồ không bị ghi đè");
    return;
  }
  fresh = true;
  const output = lake();
  assert.match(output, /^mã thoát 1\n/, output);
  const files = snapshots();
  assert.ok(files.includes("2026-10"), files.join(", "));
  assert.ok(!files.includes("2026-11"), files.join(", "));
});

test("a civil servant saves a draft of this month's form and edits it the way the screen does", async () => {
  const staff = who("ltpthao");
  const filter = `period_id=eq.${december}&official_id=eq.${staff.official}`;
  assert.deepEqual((await api(staff, "GET", `monthly_forms?${filter}`)).json(), []);
  const created = await api(staff, "POST", "monthly_forms", {
    period_id: december,
    official_id: staff.official,
    strengths: "Hoàn thành các báo cáo đúng hạn",
    weaknesses: null,
  });
  assert.equal(created.status, 201, created.body);
  const scores = await api(
    staff,
    "POST",
    "general_scores",
    [
      ["I.1", 5],
      ["I.2", 5],
      ["II.1", 2.5],
    ].map(([criterion, self]) => ({ period_id: december, official_id: staff.official, criterion, self_score: self })),
  );
  assert.equal(scores.status, 201, scores.body);
  assert.match(await patch(staff, `general_scores?${filter}&criterion=eq.I.1`, { self_score: 5.5 }, 400), /Điểm vượt mức tối đa 5(\.0)? của tiêu chí I\.1/);
  await patch(staff, `general_scores?${filter}&criterion=eq.II.1`, { self_score: 2 });
  await patch(staff, `monthly_forms?${filter}`, { strengths: "Hoàn thành các báo cáo đúng hạn", weaknesses: "Chưa chủ động đề xuất cách làm mới" });
  assert.equal(psql(`SELECT count(*) || '|' || sum(self_score) FROM kpi.general_scores WHERE period_id = ${december} AND official_id = ${staff.official}`), "3|12.0");
  const dashboard = await api(staff, "POST", "rpc/dashboard_summary", { period: december });
  assert.equal(dashboard.status, 403, dashboard.body);
});

test("a head approves a task and the dashboard of the leaders gets the new score within two seconds", async () => {
  const head = who("cmtri");
  const leader = who("lqthinh");
  const staff = who("ltpthao");
  const id = Number(psql(`SELECT id FROM kpi.assignments WHERE period_id = ${december} AND official_id = ${staff.official} AND stage = 'submitted' ORDER BY id LIMIT 1`));
  assert.ok(id > 0);
  const scoreOf = async (): Promise<number> => {
    const reply = await api(leader, "POST", "rpc/dashboard_people", { period: december });
    assert.equal(reply.status, 200, reply.body);
    return Number((reply.json() as { official_id: number; total: number }[]).find((row) => row.official_id === staff.official)!.total);
  };
  const before = await scoreOf();
  const channel = "role:kpi.lanh-dao";
  const client = new Centrifuge(`${BASE.replace(/^http/, "ws")}/realtime/connection/websocket`, { getToken: () => leader.token() });
  const subscription = client.newSubscription(channel, {
    getToken: async () => ((await core(leader, "POST", "realtime/token", { channel })).json() as { token: string }).token,
  });
  let started = 0;
  let arrived = 0;
  subscription.on("publication", (context) => {
    if (started > 0 && arrived === 0 && (context.data as { scores?: number }).scores === december) {
      arrived = Date.now();
    }
  });
  try {
    await new Promise<void>((resolve) => {
      subscription.on("subscribed", () => resolve());
      subscription.subscribe();
      client.connect();
    });
    const step = await task(head, `Công việc số ${id}`, "review");
    await rpc(head, "review_assignment", { task: id, outcome: "approve" });
    started = Date.now();
    await complete(head, step, "approve");
    await eventually(async () => (arrived > 0 ? true : undefined), "tin điểm mới trên kênh của lãnh đạo", 10);
    assert.ok(arrived - started < 2000, `điểm đổi sau ${arrived - started} ms`);
    await reaches(id, "approved");
    assert.notEqual(await scoreOf(), before);
  } finally {
    client.disconnect();
  }
});

test("personnel staff no longer stand in for the evaluator of the director, and the head of the managing body evaluates nobody else", async () => {
  const hr = who("dtttam");
  const chair = who("hmdat");
  const director = who("lqthinh");
  const filter = `period_id=eq.${november}&official_id=eq.${director.official}`;
  const held = Number(psql(`SELECT id FROM kpi.assignments WHERE period_id = ${november} AND stage = 'submitted'`));
  assert.equal(await patch(hr, `monthly_forms?${filter}`, { submitted_at: null }), "[]");
  assert.equal(await patch(hr, `leader_assessments?${filter}`, { organizing: "full", unity: "full" }), "[]");
  const review = await api(hr, "POST", "rpc/review_assignment", { task: held, outcome: "approve" });
  assert.equal(review.status, 403, review.body);
  assert.equal(psql(`SELECT (submitted_at IS NOT NULL)::text FROM kpi.monthly_forms WHERE period_id = ${november} AND official_id = ${director.official}`), "true");

  const head = who("cmtri");
  assert.equal(await patch(chair, `monthly_forms?period_id=eq.${november}&official_id=eq.${head.official}`, { reviewer_comment: "Thử ghi nhận xét" }), "[]");
  const product = Number(psql("SELECT products.id FROM kpi.products JOIN kpi.catalogs ON catalogs.id = products.catalog_id WHERE catalogs.status = 'approved' AND catalogs.year = 2026 ORDER BY products.id LIMIT 1"));
  const assigned = await api(chair, "POST", "assignments", {
    period_id: december,
    official_id: head.official,
    product_id: product,
    title: "Báo cáo nhanh gửi Ủy ban nhân dân tỉnh",
    quantity: 1,
    due_on: "2026-12-14",
  });
  assert.equal(assigned.status, 403, assigned.body);
});

test("last month closes once the head of the managing body returns, receives and confirms the form of the director after approving the task", async () => {
  const hr = who("dtttam");
  const chair = who("hmdat");
  const director = who("lqthinh");
  const filter = `period_id=eq.${november}&official_id=eq.${director.official}`;
  const where = `period_id = ${november} AND official_id = ${director.official}`;
  const held = Number(psql(`SELECT id FROM kpi.assignments WHERE period_id = ${november} AND stage = 'submitted'`));
  const blocked = await api(hr, "POST", "rpc/close_period", { period: november });
  assert.equal(blocked.status, 400, blocked.body);
  assert.match(blocked.body, new RegExp(`Công việc số ${held} của Lê Quang Thịnh đang chờ duyệt; Phiếu của Lê Quang Thịnh đang chờ Hoàng Minh Đạt xác nhận`));

  await patch(chair, `monthly_forms?${filter}`, { submitted_at: null });
  const [score] = (await api(director, "GET", `general_scores?${filter}&criterion=eq.III.1`)).json() as { self_score: number }[];
  await patch(director, `general_scores?${filter}&criterion=eq.III.1`, { self_score: Number(score!.self_score) - 0.5 });
  await patch(director, `monthly_forms?${filter}`, {
    strengths: "Chỉ đạo các phòng hoàn thành kế hoạch công tác của tháng",
    weaknesses: "Một báo cáo gửi Ủy ban nhân dân tỉnh còn chậm",
  });
  await patch(director, `monthly_forms?${filter}`, { submitted_at: SERVER_TIME });
  assert.equal(psql(`SELECT (submitted_at::date = current_date)::text FROM kpi.monthly_forms WHERE ${where}`), "true");
  assert.equal(
    psql(`SELECT count(*) FROM core.notifications WHERE recipient = '${chair.sub}' AND dedup_key LIKE 'form:${november}:${director.official}:sent:%'`),
    "1",
  );

  const early = await patch(chair, `monthly_forms?${filter}`, { reviewer_comment: "Đồng ý với kết quả tự đánh giá.", confirmed_at: SERVER_TIME }, 400);
  assert.match(early, new RegExp(`vì công việc số ${held} đang chờ duyệt`));
  await review(chair, held, "approve");

  const reduced = { organizing: "full", organizing_reason: null, unity: "reduced" };
  assert.match(await patch(chair, `leader_assessments?${filter}`, { ...reduced, unity_reason: "Chưa đoàn kết" }, 400), /ít nhất 50 ký tự/);
  await patch(chair, `leader_assessments?${filter}`, { ...reduced, unity_reason: UNITY });

  const stored = (await api(chair, "GET", `general_scores?${filter}&order=criterion`)).json() as { criterion: string; self_score: number }[];
  assert.equal(stored.length, 10);
  const lowered = Number(stored.find((row) => row.criterion === "II.4")!.self_score) - 0.5;
  const bare = await patch(chair, `general_scores?${filter}&criterion=eq.II.4`, { confirmed_score: lowered, adjust_reason: null }, 400);
  assert.match(bare, /Sửa điểm tự chấm phải ghi lý do dài ít nhất 50 ký tự/);
  for (const row of stored) {
    const changed = row.criterion === "II.4";
    await patch(chair, `general_scores?${filter}&criterion=eq.${row.criterion}`, {
      confirmed_score: changed ? lowered : Number(row.self_score),
      adjust_reason: changed ? REASON : null,
    });
  }
  await patch(chair, `monthly_forms?${filter}`, { reviewer_comment: "Đồng ý với kết quả tự đánh giá, trừ mục II.4.", confirmed_at: SERVER_TIME });
  assert.equal(psql(`SELECT confirmed_by || '|' || (confirmed_at::date = current_date) FROM kpi.monthly_forms WHERE ${where}`), `${chair.official}|true`);

  const closed = await api(hr, "POST", "rpc/close_period", { period: november });
  assert.equal(closed.status, 200, closed.body);
  assert.equal(closed.json(), 30);
  const again = await api(hr, "POST", "rpc/close_period", { period: november });
  assert.equal(again.status, 409, again.body);
  assert.match(again.body, /đã được tổng hợp và khóa lúc/);
  assert.match(await patch(director, `monthly_forms?${filter}`, { strengths: "Sửa sau khi khóa" }, 403), /Kỳ đã chốt/);
  const general = psql(`SELECT general_points FROM kpi.period_results WHERE ${where}`);
  assert.equal(Number(general), Number(psql(`SELECT sum(confirmed_score) FROM kpi.general_scores WHERE ${where}`)));
});

test("saigonos lake run puts the month into the data lake after the app closes it", (t) => {
  if (!fresh) {
    t.skip("hồ dữ liệu đã có file tháng 11/2026 từ lần cài đặt trước");
    return;
  }
  const output = lake();
  assert.ok(snapshots().includes("2026-11"), output);
});
