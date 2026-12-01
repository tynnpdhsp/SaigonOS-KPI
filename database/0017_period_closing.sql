-- SPDX-License-Identifier: Apache-2.0
CREATE FUNCTION score_level(total numeric, config kpi.config_versions) RETURNS text
LANGUAGE sql IMMUTABLE
SET search_path = ''
RETURN CASE
    WHEN total IS NULL THEN NULL
    WHEN total >= (config).excellent_from THEN 'excellent'
    WHEN total >= (config).good_from THEN 'good'
    WHEN total >= (config).pass_from THEN 'pass'
    ELSE 'fail'
END;

CREATE FUNCTION points_text(value numeric) RETURNS text
LANGUAGE sql IMMUTABLE
SET search_path = ''
RETURN replace(to_char(round(value, 2), 'FM999990.00'), '.', ',');

ALTER TABLE period_results ADD COLUMN score_level text CHECK (score_level IN ('excellent', 'good', 'pass', 'fail'));
ALTER TABLE period_results DISABLE TRIGGER append_only;
UPDATE period_results SET score_level = kpi.score_level(period_results.total, config_versions)
FROM periods
JOIN config_versions ON config_versions.id = periods.config_version_id
WHERE periods.id = period_results.period_id;
ALTER TABLE period_results ENABLE ALWAYS TRIGGER append_only;

CREATE FUNCTION close_blockers(period integer)
RETURNS TABLE (kind text, official_id integer, item bigint, message text)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    span kpi.periods;
BEGIN
    IF core.uid() IS NOT NULL AND NOT core.has_role('kpi.to-chuc-can-bo') THEN
        RAISE EXCEPTION 'Chỉ tổ chức cán bộ được tổng hợp và khóa kết quả của kỳ' USING ERRCODE = 'insufficient_privilege';
    END IF;
    SELECT * INTO span FROM kpi.periods WHERE periods.id = close_blockers.period;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Không có kỳ %', close_blockers.period USING ERRCODE = 'PT404';
    END IF;
    IF span.status = 'closed' THEN
        RETURN;
    END IF;
    IF span.due_to >= current_date THEN
        RETURN QUERY SELECT 'running'::text, NULL::integer, NULL::bigint,
            format('%s chưa kết thúc, ngày cuối của kỳ là %s', initcap(kpi.period_label(span.id)), kpi.day_text(span.due_to));
    END IF;
    RETURN QUERY
    WITH people AS (
        SELECT officials.id, officials.full_name, officials.role
        FROM kpi.officials
        WHERE kpi.needs_form(officials.id, span.id)
    ),
    found AS (
        SELECT 1 AS rank, 'task'::text AS kind, assignments.official_id, assignments.id AS item,
            format('Công việc số %s của %s %s', assignments.id, kpi.name_of(assignments.official_id), kpi.stage_label(assignments.stage)) AS message
        FROM kpi.assignments
        WHERE assignments.period_id = span.id AND assignments.stage IN ('draft', 'submitted', 'unable')
        UNION ALL
        SELECT 2, 'request', work_requests.official_id, work_requests.id,
            format('Đề xuất số %s của %s chưa được duyệt', work_requests.id, kpi.name_of(work_requests.official_id))
        FROM kpi.work_requests
        WHERE work_requests.period_id = span.id AND work_requests.status = 'pending'
        UNION ALL
        SELECT 3, 'no_tasks', people.id, NULL,
            format('%s chưa được giao công việc nào theo kế hoạch trong kỳ', people.full_name)
        FROM people
        WHERE NOT EXISTS (
            SELECT FROM kpi.assignments
            WHERE assignments.period_id = span.id AND assignments.official_id = people.id AND assignments.kind = 'planned'
        )
        UNION ALL
        SELECT 4, 'form', people.id, NULL,
            CASE
                WHEN form.official_id IS NULL THEN format('%s chưa lập phiếu %s', people.full_name, kpi.period_label(span.id))
                WHEN form.submitted_at IS NULL THEN format('Phiếu của %s chưa được gửi', people.full_name)
                ELSE format('Phiếu của %s đang chờ %s xác nhận', people.full_name,
                    coalesce(kpi.name_of(kpi.evaluator_of(people.id)), 'tổ chức cán bộ'))
            END
        FROM people
        LEFT JOIN kpi.monthly_forms AS form ON form.period_id = span.id AND form.official_id = people.id
        WHERE form.confirmed_at IS NULL
    )
    SELECT found.kind, found.official_id, found.item, found.message
    FROM found
    ORDER BY found.rank, found.official_id NULLS FIRST, found.item;
END
$$;

CREATE OR REPLACE FUNCTION close_period(period integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    span kpi.periods;
    label text;
    config kpi.config_versions := kpi.current_config();
    blockers text[];
    incomplete integer;
    closed integer;
    result record;
BEGIN
    IF core.uid() IS NOT NULL AND NOT core.has_role('kpi.to-chuc-can-bo') THEN
        RAISE EXCEPTION 'Chỉ tổ chức cán bộ được tổng hợp và khóa kết quả của kỳ' USING ERRCODE = 'insufficient_privilege';
    END IF;
    SELECT * INTO span FROM kpi.periods WHERE periods.id = close_period.period FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Không có kỳ %', close_period.period USING ERRCODE = 'PT404';
    END IF;
    label := kpi.period_label(span.id);
    IF span.status = 'closed' THEN
        RAISE EXCEPTION 'Kết quả % đã được tổng hợp và khóa lúc %', label, to_char(span.closed_at, 'HH24:MI "ngày" DD/MM/YYYY')
            USING ERRCODE = 'PT409';
    END IF;
    SELECT array_agg(blocker.message) INTO blockers FROM kpi.close_blockers(close_period.period) AS blocker;
    IF cardinality(blockers) > 0 THEN
        RAISE EXCEPTION 'Chưa tổng hợp và khóa được kết quả % vì còn % việc chưa xong: %', label, cardinality(blockers),
            array_to_string(blockers[1:5], '; ')
                || CASE WHEN cardinality(blockers) > 5 THEN format('; và %s việc khác', cardinality(blockers) - 5) ELSE '' END;
    END IF;
    SELECT count(*) INTO incomplete FROM kpi.compute_scores(close_period.period) AS score WHERE score.total IS NULL AND NOT score.absent;
    IF incomplete > 0 THEN
        RAISE EXCEPTION 'Còn % công chức chưa đủ dữ liệu để tính điểm của kỳ', incomplete;
    END IF;
    EXECUTE format('SET LOCAL kpi.closing = %L', close_period.period);
    INSERT INTO kpi.period_results (
        period_id, official_id, unit_id, role, absent, assigned, completed, on_time, quality,
        a, b, c, d, dd, e, result_rate, result_points, general_points, total, score_level
    )
    SELECT close_period.period, score.official_id, score.unit_id, score.role, score.absent, score.assigned, score.completed,
        score.on_time, score.quality, score.a, score.b, score.c, score.d, score.dd, score.e, score.result_rate, score.result_points,
        score.general_points, score.total, kpi.score_level(score.total, config)
    FROM kpi.compute_scores(close_period.period) AS score;
    GET DIAGNOSTICS closed = ROW_COUNT;
    UPDATE kpi.periods
    SET status = 'closed', closed_at = now(), closed_by = core.uid(), config_version_id = config.id
    WHERE periods.id = close_period.period;
    SET LOCAL kpi.closing = '';
    IF core.uid() IS NOT NULL THEN
        FOR result IN
            SELECT period_results.official_id, period_results.total FROM kpi.period_results
            WHERE period_results.period_id = close_period.period AND period_results.total IS NOT NULL
        LOOP
            PERFORM kpi.send_notice(
                result.official_id,
                'period:' || close_period.period || ':closed',
                format('Kết quả %s đã được tổng hợp và khóa', label),
                '/apps/kpi/my-scores?period=' || close_period.period,
                false,
                format('Tổng điểm theo dõi, đánh giá %s của bạn là %s điểm.', label, kpi.points_text(result.total))
            );
        END LOOP;
    END IF;
    PERFORM core.publish('role:kpi.to-chuc-can-bo', jsonb_build_object('period', close_period.period));
    PERFORM core.publish('role:kpi.lanh-dao', jsonb_build_object('period', close_period.period));
    RETURN closed;
END
$$;

CREATE VIEW period_snapshot AS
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
    period_results.score_level
FROM kpi.periods
LEFT JOIN kpi.period_results ON period_results.period_id = periods.id
WHERE period_results.official_id IS NOT NULL OR periods.status = 'open';

CREATE VIEW task_snapshot AS
SELECT periods.due_to AS period_end,
    periods.id AS period_id,
    periods.closed_at,
    assignments.id AS assignment_id,
    assignments.official_id,
    assignments.kind,
    assignments.basis,
    assignments.product_id,
    assignments.title,
    assignments.output,
    assignments.coefficient,
    assignments.share,
    assignments.quantity,
    assignments.due_on,
    assignments.transferred,
    assignments.transferred_from,
    assignments.completed_quantity,
    assignments.completed_on,
    assignments.rework_count,
    assignments.delay_excuse IS NOT NULL AS delay_excused,
    assignments.quality_excuse IS NOT NULL AS quality_excused,
    assignments.approved_by,
    assignments.approved_at,
    report.id AS report_id,
    report.files AS report_files
FROM kpi.periods
LEFT JOIN kpi.assignments ON assignments.period_id = periods.id
LEFT JOIN LATERAL (
    SELECT work_actions.id, work_actions.files
    FROM kpi.work_actions
    WHERE work_actions.assignment_id = assignments.id AND work_actions.kind = 'report' AND work_actions.committed_at IS NOT NULL
    ORDER BY work_actions.committed_at DESC, work_actions.id DESC
    LIMIT 1
) AS report ON assignments.approved_at IS NOT NULL
WHERE assignments.id IS NOT NULL OR periods.status = 'open';

GRANT EXECUTE ON FUNCTION close_blockers(integer) TO kpi_user;
