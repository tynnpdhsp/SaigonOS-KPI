// SPDX-License-Identifier: Apache-2.0
import type { TestDatabase } from "./database.ts";

export interface Task {
  coefficient: number;
  quantity: number;
  due: string;
  done?: number;
  doneOn?: string;
  rework?: number;
  kind?: "planned" | "extra" | "adhoc";
  share?: number;
  transferred?: boolean;
  transferredFrom?: number;
  delayExcuse?: string;
  qualityExcuse?: string;
}

export const OUTSIDE_REASON = "Việc phát sinh theo chỉ đạo của lãnh đạo, chưa có sản phẩm tương ứng trong danh mục";

export async function period(db: TestDatabase, number: number, year = 2026): Promise<number> {
  const [row] = await db.owner("INSERT INTO periods (year, number) VALUES ($1, $2) RETURNING id", [year, number]);
  return Number(row!.id);
}

export async function task(db: TestDatabase, periodId: number, official: number, spec: Task): Promise<number> {
  const approved = spec.done !== undefined;
  const [row] = await db.flow(
    `INSERT INTO assignments (period_id, official_id, basis, title, output, outside_reason, coefficient, share, kind, quantity, due_on,
        transferred, transferred_from, completed_quantity, completed_on, approved_at, rework_count,
        delay_excuse, delay_excused_by, quality_excuse, quality_excused_by, stage)
     VALUES ($1, $2, 'outside', 'Việc thử', 'Văn bản', '${OUTSIDE_REASON}', $3, $4, $5, $6, $7, $8, $9, $10, $11,
        CASE WHEN $12 THEN now() END, $13, $14, CASE WHEN $14::text IS NOT NULL THEN $2::integer END,
        $15, CASE WHEN $15::text IS NOT NULL THEN $2::integer END,
        CASE WHEN $8 THEN 'transferred' WHEN $12 THEN 'approved' ELSE 'draft' END)
     RETURNING id`,
    [
      periodId,
      official,
      spec.coefficient,
      spec.share ?? 1,
      spec.kind ?? "planned",
      spec.quantity,
      spec.due,
      spec.transferred ?? false,
      spec.transferredFrom ?? null,
      spec.done ?? null,
      spec.doneOn ?? null,
      approved,
      spec.rework ?? 0,
      spec.delayExcuse ?? null,
      spec.qualityExcuse ?? null,
    ],
  );
  return Number(row!.id);
}

export async function general(db: TestDatabase, periodId: number, official: number, points?: Record<string, number>): Promise<void> {
  await db.owner(
    "INSERT INTO monthly_forms (period_id, official_id, strengths, weaknesses) VALUES ($1, $2, 'Hoàn thành công việc được giao', 'Chưa có')",
    [periodId, official],
  );
  await db.owner(
    `INSERT INTO general_scores (period_id, official_id, criterion, self_score, confirmed_score)
     SELECT $1, $2, code, coalesce(($3::jsonb ->> code)::numeric, max_points), coalesce(($3::jsonb ->> code)::numeric, max_points)
     FROM general_criteria`,
    [periodId, official, JSON.stringify(points ?? {})],
  );
}

export async function confirmForms(db: TestDatabase, periodId: number, personnel: number): Promise<void> {
  await db.owner("UPDATE monthly_forms SET submitted_at = now() WHERE period_id = $1 AND submitted_at IS NULL", [periodId]);
  for (;;) {
    const rows = await db.owner(
      `UPDATE monthly_forms SET reviewer_comment = 'Đạt yêu cầu', confirmed_at = now(),
          confirmed_by = coalesce(evaluator_of(official_id), $2)
       WHERE period_id = $1 AND confirmed_at IS NULL AND form_blocker(period_id, official_id) IS NULL
       RETURNING official_id`,
      [periodId, personnel],
    );
    if (rows.length === 0) {
      return;
    }
  }
}

export async function leader(db: TestDatabase, periodId: number, official: number, organizing = "full", unity = "full"): Promise<void> {
  await db.owner(
    `INSERT INTO leader_assessments (period_id, official_id, organizing, organizing_reason, unity, unity_reason)
     VALUES ($1, $2, $3, CASE WHEN $3 = 'reduced' THEN 'Còn chậm trễ kéo dài trong thực hiện kế hoạch công tác của tháng' END,
        $4, CASE WHEN $4 = 'reduced' THEN 'Có phản ánh về mất đoàn kết kéo dài trong tập thể đơn vị trong kỳ' END)`,
    [periodId, official, organizing, unity],
  );
}

export const HANDBOOK_TASKS: Task[] = [
  { coefficient: 1.0, quantity: 5, due: "2026-11-15", done: 4, doneOn: "2026-11-19", rework: 0 },
  { coefficient: 2.7, quantity: 3, due: "2026-11-10", done: 3, doneOn: "2026-11-12", rework: 1 },
  { coefficient: 3.7, quantity: 1, due: "2026-11-19", done: 0.8, doneOn: "2026-11-18", rework: 2 },
];
