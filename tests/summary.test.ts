// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { Caller } from "./support/database.ts";
import { TestDatabase } from "./support/database.ts";
import { organization, type Organization } from "./support/fixtures.ts";

let db: TestDatabase;
let org: Organization;

before(async () => {
  db = await TestDatabase.create();
  org = await organization(db);
});

after(async () => {
  await db.drop();
});

async function closed(kind: "month" | "quarter", year: number, number: number, totals: Record<number, number | null>): Promise<void> {
  const [row] = await db.owner("INSERT INTO periods (kind, year, number) VALUES ($1, $2, $3) RETURNING id", [kind, year, number]);
  const id = Number(row!.id);
  await db.ownerTransaction([
    [`SET LOCAL kpi.closing = '${id}'`, []],
    [
      `INSERT INTO period_results (period_id, official_id, unit_id, role, absent, assigned, completed, on_time, quality, total)
       SELECT $1, officials.id, officials.unit_id, officials.role, v.total IS NULL, 0, 0, 0, 0, v.total::numeric
       FROM jsonb_each_text($2::jsonb) AS v (id, total) JOIN officials ON officials.id = v.id::integer`,
      [id, JSON.stringify(totals)],
    ],
    ["UPDATE periods SET status = 'closed', closed_at = now(), config_version_id = (SELECT id FROM current_config()) WHERE id = $1", [id]],
  ]);
}

async function summary(caller: Caller, year: number): Promise<string[]> {
  const rows = await db.as(caller, "SELECT official_id, part, number, average::float, months, expected FROM results_summary($1)", [year]);
  return rows.map((row) => `${row.official_id} ${row.part} ${row.number}: ${row.average} (${row.months}/${row.expected})`);
}

test("quarters, both halves and the year average the closed months that have a score", async () => {
  const { staffA1: a1, staffA2: a2, staffB1: b1 } = org;
  await closed("month", 2026, 1, { [a1.id]: 80, [a2.id]: 60, [b1.id]: 90 });
  await closed("month", 2026, 2, { [a1.id]: 70, [a2.id]: 60, [b1.id]: null });
  await closed("month", 2026, 3, { [a1.id]: 90, [a2.id]: 60, [b1.id]: 70 });
  await closed("month", 2026, 4, { [a1.id]: 100 });
  await db.owner("INSERT INTO periods (year, number) VALUES (2026, 5)");
  await closed("month", 2026, 7, { [a1.id]: 60 });

  const everyone = await summary(org.hr.caller, 2026);
  const of = (id: number) => everyone.filter((line) => line.startsWith(`${id} `));
  assert.deepEqual(of(a1.id), [
    `${a1.id} half 1: 85 (4/6)`,
    `${a1.id} half 2: 60 (1/6)`,
    `${a1.id} month 1: 80 (1/1)`,
    `${a1.id} month 2: 70 (1/1)`,
    `${a1.id} month 3: 90 (1/1)`,
    `${a1.id} month 4: 100 (1/1)`,
    `${a1.id} month 7: 60 (1/1)`,
    `${a1.id} quarter 1: 80 (3/3)`,
    `${a1.id} quarter 2: 100 (1/3)`,
    `${a1.id} quarter 3: 60 (1/3)`,
    `${a1.id} year 1: 80 (5/12)`,
  ]);
  assert.ok(of(b1.id).includes(`${b1.id} quarter 1: 80 (2/3)`), "a month without a score is left out of the average");
  assert.ok(of(b1.id).includes(`${b1.id} year 1: 80 (2/12)`));

  assert.deepEqual(new Set((await summary(org.staffA2.caller, 2026)).map((line) => line.split(" ")[0])), new Set([String(a2.id)]));
  assert.deepEqual(
    new Set((await summary(org.headA.caller, 2026)).map((line) => line.split(" ")[0])),
    new Set([String(a1.id), String(a2.id)]),
  );
});

test("a year followed by quarters averages its quarters", async () => {
  await closed("quarter", 2027, 1, { [org.staffA1.id]: 80 });
  await closed("quarter", 2027, 2, { [org.staffA1.id]: 90 });
  await closed("quarter", 2027, 3, { [org.staffA1.id]: 70 });
  assert.deepEqual(await summary(org.staffA1.caller, 2027), [
    `${org.staffA1.id} half 1: 85 (2/2)`,
    `${org.staffA1.id} half 2: 70 (1/2)`,
    `${org.staffA1.id} quarter 1: 80 (1/1)`,
    `${org.staffA1.id} quarter 2: 90 (1/1)`,
    `${org.staffA1.id} quarter 3: 70 (1/1)`,
    `${org.staffA1.id} year 1: 80 (3/4)`,
  ]);
});
