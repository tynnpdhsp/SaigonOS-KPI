-- SPDX-License-Identifier: Apache-2.0
CREATE FUNCTION require_overview() RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NOT (core.has_role('kpi.to-chuc-can-bo') OR core.has_role('kpi.lanh-dao')) THEN
        RAISE EXCEPTION 'Chỉ tổ chức cán bộ và lãnh đạo xem được bảng điều khiển' USING ERRCODE = 'insufficient_privilege';
    END IF;
END
$$;

CREATE FUNCTION department_of(unit integer) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN (
    WITH RECURSIVE chain (id, parent_id, depth) AS (
        SELECT units.id, units.parent_id, 0 FROM kpi.units WHERE units.id = department_of.unit
        UNION ALL
        SELECT parent.id, parent.parent_id, chain.depth + 1 FROM kpi.units AS parent JOIN chain ON parent.id = chain.parent_id
    )
    SELECT chain.id
    FROM chain
    WHERE chain.parent_id IS NULL
        OR EXISTS (SELECT FROM kpi.units AS top WHERE top.id = chain.parent_id AND top.parent_id IS NULL)
    ORDER BY chain.depth
    LIMIT 1
);

CREATE FUNCTION results_of(period integer)
RETURNS TABLE (
    official_id integer, unit_id integer, role text, absent boolean, assigned numeric, completed numeric,
    a numeric, b numeric, c numeric, d numeric, dd numeric, e numeric,
    result_points numeric, general_points numeric, total numeric, score_level text
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF kpi.period_status(results_of.period) = 'closed' THEN
        RETURN QUERY
        SELECT r.official_id, r.unit_id, r.role, r.absent, r.assigned, r.completed, r.a, r.b, r.c, r.d, r.dd, r.e,
            r.result_points, r.general_points, r.total, r.score_level
        FROM kpi.period_results AS r
        WHERE r.period_id = results_of.period;
    ELSE
        RETURN QUERY
        SELECT s.official_id, s.unit_id, s.role, s.absent, s.assigned, s.completed, s.a, s.b, s.c, s.d, s.dd, s.e,
            s.result_points, s.general_points, s.total, kpi.score_level(s.total, kpi.period_config(results_of.period))
        FROM kpi.compute_scores(results_of.period) AS s;
    END IF;
END
$$;

CREATE FUNCTION dashboard_people(period integer, unit integer DEFAULT NULL, job_position integer DEFAULT NULL)
RETURNS TABLE (
    official_id integer, unit_id integer, job_position_id integer, role text, absent boolean, assigned numeric, completed numeric,
    a numeric, b numeric, c numeric, d numeric, dd numeric, e numeric, result_points numeric, general_points numeric,
    total numeric, score_level text, tasks integer, late_tasks integer
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    PERFORM kpi.require_overview();
    RETURN QUERY
    WITH work AS (
        SELECT assignments.official_id,
            count(*)::integer AS tasks,
            count(*) FILTER (
                WHERE CASE
                    WHEN assignments.stage IN ('approved', 'submitted') THEN assignments.completed_on > assignments.due_on
                    ELSE assignments.due_on < current_date
                END
            )::integer AS late_tasks
        FROM kpi.assignments
        WHERE assignments.period_id = dashboard_people.period AND assignments.stage NOT IN ('draft', 'transferred')
        GROUP BY assignments.official_id
    )
    SELECT r.official_id, r.unit_id, officials.job_position_id, r.role, r.absent, r.assigned, r.completed,
        r.a, r.b, r.c, r.d, r.dd, r.e, r.result_points, r.general_points, r.total, r.score_level,
        coalesce(work.tasks, 0), coalesce(work.late_tasks, 0)
    FROM kpi.results_of(dashboard_people.period) AS r
    JOIN kpi.officials ON officials.id = r.official_id
    LEFT JOIN work ON work.official_id = r.official_id
    WHERE (dashboard_people.unit IS NULL OR kpi.in_subtree(r.unit_id, dashboard_people.unit))
        AND (dashboard_people.job_position IS NULL OR officials.job_position_id = dashboard_people.job_position)
    ORDER BY r.official_id;
END
$$;

CREATE FUNCTION dashboard_summary(period integer, unit integer DEFAULT NULL, job_position integer DEFAULT NULL)
RETURNS TABLE (
    closed boolean, officials integer, scored integer, average numeric, tasks integer, late_tasks integer, late_rate numeric,
    below_pass integer, excellent integer, good integer, pass integer, fail integer
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT kpi.period_status(dashboard_summary.period) = 'closed',
        count(*)::integer,
        count(people.total)::integer,
        avg(people.total),
        coalesce(sum(people.tasks), 0)::integer,
        coalesce(sum(people.late_tasks), 0)::integer,
        sum(people.late_tasks)::numeric / nullif(sum(people.tasks), 0),
        count(*) FILTER (WHERE people.total < (kpi.period_config(dashboard_summary.period)).pass_from)::integer,
        count(*) FILTER (WHERE people.score_level = 'excellent')::integer,
        count(*) FILTER (WHERE people.score_level = 'good')::integer,
        count(*) FILTER (WHERE people.score_level = 'pass')::integer,
        count(*) FILTER (WHERE people.score_level = 'fail')::integer
    FROM kpi.dashboard_people(dashboard_summary.period, dashboard_summary.unit, dashboard_summary.job_position) AS people
$$;

CREATE FUNCTION dashboard_trend(year integer, unit integer DEFAULT NULL, job_position integer DEFAULT NULL)
RETURNS TABLE (period_id integer, number integer, closed boolean, department_id integer, average numeric, scored integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    span kpi.periods;
BEGIN
    PERFORM kpi.require_overview();
    FOR span IN
        SELECT * FROM kpi.periods
        WHERE periods.year = dashboard_trend.year AND periods.due_from <= current_date
        ORDER BY periods.number
    LOOP
        RETURN QUERY
        SELECT span.id, span.number::integer, span.status = 'closed', kpi.department_of(r.unit_id), avg(r.total), count(r.total)::integer
        FROM kpi.results_of(span.id) AS r
        JOIN kpi.officials ON officials.id = r.official_id
        WHERE (dashboard_trend.unit IS NULL OR kpi.in_subtree(r.unit_id, dashboard_trend.unit))
            AND (dashboard_trend.job_position IS NULL OR officials.job_position_id = dashboard_trend.job_position)
        GROUP BY kpi.department_of(r.unit_id)
        ORDER BY kpi.department_of(r.unit_id);
    END LOOP;
END
$$;

CREATE FUNCTION projected_total(period integer, official integer) RETURNS numeric
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    config kpi.config_versions := kpi.period_config(projected_total.period);
    person kpi.officials;
    work record;
    general record;
    assessment kpi.leader_assessments;
    rate numeric;
BEGIN
    SELECT * INTO person FROM kpi.officials WHERE officials.id = projected_total.official;
    SELECT sum(t.assigned) AS assigned, sum(t.completed) AS completed, sum(t.on_time) AS on_time, sum(t.quality) AS quality
    INTO work
    FROM kpi.assignment_scores AS t
    JOIN kpi.assignments ON assignments.id = t.id
    WHERE t.period_id = projected_total.period
        AND t.official_id = projected_total.official
        AND (
            assignments.stage IN ('approved', 'transferred')
            OR (assignments.stage IN ('open', 'unable') AND assignments.due_on < current_date)
        );
    IF coalesce(work.assigned, 0) = 0 THEN
        RETURN NULL;
    END IF;
    rate := work.completed / work.assigned + work.quality / work.assigned + work.on_time / work.assigned;
    IF person.role = 'staff' THEN
        rate := rate / 3;
    ELSE
        SELECT * INTO assessment FROM kpi.leader_assessments
        WHERE leader_assessments.period_id = projected_total.period AND leader_assessments.official_id = projected_total.official;
        rate := (
            rate + 1
            + CASE WHEN assessment.organizing = 'reduced' THEN config.leader_reduced ELSE 1 END
            + CASE WHEN assessment.unity = 'reduced' THEN config.leader_reduced ELSE 1 END
        ) / 6;
    END IF;
    SELECT count(*) AS scored, sum(coalesce(general_scores.confirmed_score, general_scores.self_score)) AS points INTO general
    FROM kpi.general_scores
    WHERE general_scores.period_id = projected_total.period AND general_scores.official_id = projected_total.official;
    RETURN CASE WHEN general.scored = (SELECT count(*) FROM kpi.general_criteria) THEN general.points ELSE config.general_max END
        + least(rate * config.result_max, config.result_max);
END
$$;

CREATE FUNCTION leading_indicators(period integer)
RETURNS TABLE (
    official_id integer, unit_id integer, open_tasks integer, due_soon integer, overdue integer, waiting integer,
    projected numeric, at_risk boolean
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    config kpi.config_versions := kpi.period_config(leading_indicators.period);
BEGIN
    IF NOT (core.has_role('kpi.truong-phong') OR core.has_role('kpi.to-chuc-can-bo') OR core.has_role('kpi.lanh-dao')) THEN
        RAISE EXCEPTION 'Chỉ trưởng phòng, tổ chức cán bộ và lãnh đạo xem được chỉ số dẫn dắt' USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF kpi.period_status(leading_indicators.period) IS DISTINCT FROM 'open' THEN
        RAISE EXCEPTION 'Chỉ số dẫn dắt chỉ có ở kỳ chưa chốt';
    END IF;
    RETURN QUERY
    WITH counts AS (
        SELECT officials.id, officials.unit_id,
            count(assignments.id) FILTER (WHERE assignments.stage = 'open')::integer AS open_tasks,
            count(assignments.id) FILTER (
                WHERE assignments.stage = 'open' AND assignments.due_on BETWEEN current_date AND current_date + 2
            )::integer AS due_soon,
            count(assignments.id) FILTER (
                WHERE assignments.stage IN ('open', 'unable') AND assignments.due_on < current_date
            )::integer AS overdue,
            count(assignments.id) FILTER (WHERE assignments.stage = 'submitted')::integer AS waiting
        FROM kpi.officials
        LEFT JOIN kpi.assignments ON assignments.period_id = leading_indicators.period AND assignments.official_id = officials.id
        WHERE officials.id = ANY ((SELECT kpi.visible_officials())::integer[])
            AND kpi.active_in(officials.id, leading_indicators.period)
        GROUP BY officials.id, officials.unit_id
    )
    SELECT counts.id, counts.unit_id, counts.open_tasks, counts.due_soon, counts.overdue, counts.waiting,
        forecast.total, coalesce(forecast.total < config.pass_from, false)
    FROM counts
    CROSS JOIN LATERAL (SELECT kpi.projected_total(leading_indicators.period, counts.id) AS total) AS forecast
    ORDER BY counts.id;
END
$$;

CREATE FUNCTION warn_risk(period integer, official integer) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    config kpi.config_versions := kpi.period_config(warn_risk.period);
    span kpi.periods;
    projected numeric;
    label text;
    evaluator integer;
BEGIN
    SELECT * INTO span FROM kpi.periods WHERE periods.id = warn_risk.period;
    IF span.status <> 'open' OR span.due_to < current_date THEN
        RETURN false;
    END IF;
    projected := kpi.projected_total(warn_risk.period, warn_risk.official);
    IF projected IS NULL OR projected >= config.pass_from THEN
        RETURN false;
    END IF;
    label := kpi.period_label(warn_risk.period);
    PERFORM kpi.send_notice(
        warn_risk.official,
        'risk:' || warn_risk.period || ':' || warn_risk.official,
        format('Điểm %s có nguy cơ dưới %s điểm', label, kpi.amount(config.pass_from)),
        '/apps/kpi/my-tasks',
        false,
        format(
            'Nếu giữ tiến độ hiện tại, tổng điểm %s của bạn dự báo là %s điểm. Hãy xem các công việc đã quá hạn hoặc phải làm lại.',
            label, kpi.points_text(projected)
        )
    );
    evaluator := kpi.evaluator_of(warn_risk.official);
    IF evaluator IS NOT NULL THEN
        PERFORM kpi.send_notice(
            evaluator,
            'risk:' || warn_risk.period || ':' || warn_risk.official,
            format('%s có nguy cơ dưới %s điểm %s', kpi.name_of(warn_risk.official), kpi.amount(config.pass_from), label),
            '/apps/kpi/progress',
            false,
            format('Nếu giữ tiến độ hiện tại, tổng điểm %s dự báo là %s điểm.', label, kpi.points_text(projected))
        );
    END IF;
    RETURN true;
END
$$;

CREATE FUNCTION warn_risks(period integer) RETURNS integer
LANGUAGE sql SECURITY DEFINER
SET search_path = ''
RETURN (
    SELECT count(*) FILTER (WHERE kpi.warn_risk(warn_risks.period, officials.id))::integer
    FROM kpi.officials
    WHERE kpi.active_in(officials.id, warn_risks.period)
);

CREATE FUNCTION warn_changed_risks() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    pair record;
BEGIN
    FOR pair IN SELECT DISTINCT changed.period_id, changed.official_id FROM changed LOOP
        PERFORM kpi.warn_risk(pair.period_id, pair.official_id);
    END LOOP;
    RETURN NULL;
END
$$;
CREATE TRIGGER warn_risks AFTER UPDATE ON assignments
    REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION warn_changed_risks();

CREATE OR REPLACE FUNCTION report_overdue(variables jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    work kpi.assignments;
    planned timestamptz := (variables ->> 'overdue_at')::timestamptz;
    person integer;
BEGIN
    SELECT * INTO work FROM kpi.assignments WHERE assignments.id = (variables ->> 'assignment_id')::bigint;
    IF work.id IS NULL OR work.stage <> 'open' THEN
        RETURN NULL;
    END IF;
    FOREACH person IN ARRAY ARRAY[work.official_id, work.reviewer_id] LOOP
        PERFORM kpi.send_notice(
            person,
            'assignment:' || work.id || ':overdue',
            format('Công việc số %s đã quá hạn ngày %s', work.id, kpi.day_text(work.due_on)),
            kpi.task_link(work.id),
            kpi.telegram_in_time(planned, variables),
            format('Công việc "%s" của %s đã quá hạn ngày %s.', work.title, kpi.name_of(work.official_id), kpi.day_text(work.due_on))
        );
    END LOOP;
    PERFORM kpi.warn_risk(work.period_id, work.official_id);
    RETURN NULL;
END
$$;

CREATE FUNCTION publish_scores() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    target integer;
BEGIN
    FOR target IN SELECT DISTINCT changed.period_id FROM changed LOOP
        PERFORM core.publish('role:kpi.to-chuc-can-bo', jsonb_build_object('scores', target));
        PERFORM core.publish('role:kpi.lanh-dao', jsonb_build_object('scores', target));
    END LOOP;
    RETURN NULL;
END
$$;
CREATE TRIGGER publish_scores_insert AFTER INSERT ON assignments
    REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION publish_scores();
CREATE TRIGGER publish_scores_update AFTER UPDATE ON assignments
    REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION publish_scores();
CREATE TRIGGER publish_scores_delete AFTER DELETE ON assignments
    REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION publish_scores();
CREATE TRIGGER publish_scores_insert AFTER INSERT ON general_scores
    REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION publish_scores();
CREATE TRIGGER publish_scores_update AFTER UPDATE ON general_scores
    REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION publish_scores();
CREATE TRIGGER publish_scores_insert AFTER INSERT ON monthly_forms
    REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION publish_scores();
CREATE TRIGGER publish_scores_update AFTER UPDATE ON monthly_forms
    REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION publish_scores();
CREATE TRIGGER publish_scores_insert AFTER INSERT ON leader_assessments
    REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION publish_scores();
CREATE TRIGGER publish_scores_update AFTER UPDATE ON leader_assessments
    REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION publish_scores();

GRANT EXECUTE ON FUNCTION dashboard_people(integer, integer, integer), dashboard_summary(integer, integer, integer),
    dashboard_trend(integer, integer, integer), leading_indicators(integer) TO kpi_user;
