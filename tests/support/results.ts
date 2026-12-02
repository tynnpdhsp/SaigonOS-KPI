// SPDX-License-Identifier: Apache-2.0
import type { TestDatabase } from "./database.ts";

export async function closeMonth(db: TestDatabase, year: number, number: number, totals: Map<number, number>): Promise<number> {
  const [row] = await db.owner("INSERT INTO periods (year, number) VALUES ($1, $2) RETURNING id", [year, number]);
  const id = Number(row!.id);
  const statements: [string, unknown[]][] = [[`SET LOCAL kpi.closing = '${id}'`, []]];
  for (const [official, total] of totals) {
    statements.push([
      `INSERT INTO period_results (period_id, official_id, unit_id, role, absent, assigned, completed, on_time, quality,
           result_points, general_points, total, score_level)
       SELECT $1, id, unit_id, role, false, 1, 1, 1, 1, $3::numeric - 28, 28, $3, score_level($3, current_config())
       FROM officials WHERE id = $2`,
      [id, official, total],
    ]);
  }
  statements.push(["UPDATE periods SET status = 'closed', closed_at = now(), config_version_id = 1 WHERE id = $1", [id]]);
  await db.ownerTransaction(statements);
  return id;
}

export async function openAppeal(db: TestDatabase, sub: string, official: number, target: { period?: number; year?: number }): Promise<number> {
  const [row] = await db.as(
    { sub, roles: ["kpi.cong-chuc"] },
    "INSERT INTO appeals (official_id, period_id, year, content) VALUES ($1, $2, $3, $4) RETURNING id",
    [official, target.period ?? null, target.year ?? null, "Đề nghị xem xét lại kết quả vì sản phẩm phải làm lại do yêu cầu thay đổi sau khi giao"],
  );
  const id = Number(row!.id);
  await db.step("begin_appeal", { appeal_id: id, initiator: sub });
  return id;
}

export async function closeMonths(db: TestDatabase, year: number, numbers: number[], totals: Map<number, number>): Promise<number[]> {
  const ids: number[] = [];
  for (const number of numbers) {
    ids.push(await closeMonth(db, year, number, totals));
  }
  return ids;
}

export async function decideYear(db: TestDatabase, official: number, year: number, level: string, decidedBy: number): Promise<void> {
  const [file] = await db.superuser(
    "INSERT INTO core.files (owner, name, type, size, status) VALUES ('u-hr', 'bien-ban.pdf', 'application/pdf', 1000, 'clean') RETURNING id::text",
  );
  await db.flow(
    `INSERT INTO annual_dossiers (official_id, year, minutes_file, party_file, proposed_level, proposed_at)
     VALUES ($1, $2, $3, $3, $4, now())`,
    [official, year, file!.id, level],
  );
  await db.flow(
    `INSERT INTO annual_ratings (official_id, year, level, decision_number, decision_date, decided_by)
     VALUES ($1, $2, $3, '15/QĐ-SKHCN', make_date($2, 12, 10), $4)`,
    [official, year, level, decidedBy],
  );
}

