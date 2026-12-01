-- SPDX-License-Identifier: Apache-2.0
DROP VIEW task_snapshot;

CREATE OR REPLACE VIEW period_snapshot AS
SELECT periods.due_to AS period_end,
    periods.id AS period_id,
    periods.kind AS period_kind,
    periods.year,
    periods.number,
    periods.closed_at,
    periods.closed_by,
    periods.config_version_id,
    period_results.official_id,
    period_results.unit_id,
    period_results.role,
    period_results.absent,
    period_results.assigned,
    period_results.completed,
    period_results.on_time,
    period_results.quality,
    period_results.a,
    period_results.b,
    period_results.c,
    period_results.d,
    period_results.dd,
    period_results.e,
    period_results.result_rate,
    period_results.result_points,
    period_results.general_points,
    period_results.total,
    period_results.score_level,
    lines.tasks
FROM kpi.periods
LEFT JOIN kpi.period_results ON period_results.period_id = periods.id
LEFT JOIN LATERAL (
    SELECT jsonb_agg(
        jsonb_build_object(
            'assignment_id', assignments.id,
            'kind', assignments.kind,
            'basis', assignments.basis,
            'product_id', assignments.product_id,
            'title', assignments.title,
            'output', assignments.output,
            'coefficient', assignments.coefficient,
            'share', assignments.share,
            'quantity', assignments.quantity,
            'due_on', assignments.due_on,
            'transferred', assignments.transferred,
            'transferred_from', assignments.transferred_from,
            'completed_quantity', assignments.completed_quantity,
            'completed_on', assignments.completed_on,
            'rework_count', assignments.rework_count,
            'delay_excused', assignments.delay_excuse IS NOT NULL,
            'quality_excused', assignments.quality_excuse IS NOT NULL,
            'approved_by', assignments.approved_by,
            'approved_at', assignments.approved_at,
            'report_id', report.id,
            'report_files', report.files
        )
        ORDER BY assignments.due_on, assignments.id
    ) AS tasks
    FROM kpi.assignments
    LEFT JOIN LATERAL (
        SELECT work_actions.id, work_actions.files
        FROM kpi.work_actions
        WHERE work_actions.assignment_id = assignments.id AND work_actions.kind = 'report' AND work_actions.committed_at IS NOT NULL
        ORDER BY work_actions.committed_at DESC, work_actions.id DESC
        LIMIT 1
    ) AS report ON assignments.approved_at IS NOT NULL
    WHERE assignments.period_id = periods.id AND assignments.official_id = period_results.official_id
) AS lines ON true
WHERE period_results.official_id IS NOT NULL OR periods.status = 'open';
