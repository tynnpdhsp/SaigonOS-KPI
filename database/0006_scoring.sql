-- SPDX-License-Identifier: Apache-2.0
CREATE FUNCTION period_config(period integer) RETURNS kpi.config_versions
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN coalesce(
    (SELECT config_versions FROM kpi.periods JOIN kpi.config_versions ON config_versions.id = periods.config_version_id
     WHERE periods.id = period_config.period),
    kpi.current_config()
);

CREATE VIEW assignment_scores WITH (security_invoker = true) AS
SELECT task.*,
    greatest(task.completed - task.late_days * task.rate * task.completed, 0) AS on_time,
    CASE
        WHEN task.quality_excuse IS NOT NULL THEN task.completed
        ELSE greatest(task.completed - task.rework_count * task.rate * task.completed, 0)
    END AS quality
FROM (
    SELECT assignments.id,
        assignments.period_id,
        assignments.official_id,
        assignments.title,
        assignments.output,
        assignments.kind,
        assignments.transferred,
        assignments.coefficient * assignments.share AS effective_coefficient,
        assignments.quantity,
        assignments.due_on,
        assignments.completed_quantity,
        assignments.completed_on,
        assignments.rework_count,
        assignments.quality_excuse,
        CASE WHEN assignments.kind = 'planned' THEN assignments.coefficient * assignments.share * assignments.quantity ELSE 0 END
            AS assigned,
        CASE
            WHEN assignments.transferred OR assignments.approved_at IS NULL THEN 0
            ELSE assignments.coefficient * assignments.share * assignments.completed_quantity
        END AS completed,
        CASE
            WHEN assignments.delay_excuse IS NOT NULL OR assignments.approved_at IS NULL OR assignments.transferred THEN 0
            ELSE greatest(assignments.completed_on - assignments.due_on, 0)
        END AS late_days,
        (kpi.period_config(assignments.period_id)).deduction_rate AS rate
    FROM kpi.assignments
) AS task;

CREATE TYPE score AS (
    official_id integer,
    unit_id integer,
    role text,
    absent boolean,
    assigned numeric,
    completed numeric,
    on_time numeric,
    quality numeric,
    a numeric,
    b numeric,
    c numeric,
    d numeric,
    dd numeric,
    e numeric,
    result_rate numeric,
    result_points numeric,
    general_points numeric,
    total numeric
);

CREATE FUNCTION compute_scores(period integer) RETURNS SETOF kpi.score
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    config kpi.config_versions := kpi.period_config(period);
    span kpi.periods;
    person record;
    result kpi.score;
    totals jsonb := '{}';
    absentees jsonb := '{}';
    members integer[];
    member_total numeric;
    missing boolean;
    below boolean;
BEGIN
    SELECT * INTO span FROM kpi.periods WHERE periods.id = compute_scores.period;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Không có kỳ %', period;
    END IF;
    FOR person IN
        WITH RECURSIVE active AS (
            SELECT officials.* FROM kpi.officials
            WHERE officials.started_on <= span.due_to
                AND (officials.ended_on IS NULL OR officials.ended_on >= span.due_from)
        ),
        scope (leader, member) AS (
            SELECT leader.id, member.id
            FROM active AS leader
            JOIN active AS member ON member.id <> leader.id AND kpi.in_subtree(member.unit_id, leader.unit_id)
            WHERE leader.role = 'head'
            UNION
            SELECT supervision.deputy_id, supervision.official_id
            FROM kpi.supervision
            JOIN active AS leader ON leader.id = supervision.deputy_id
            JOIN active AS member ON member.id = supervision.official_id
        ),
        paths (official, depth) AS (
            SELECT active.id, 0 FROM active
            UNION
            SELECT scope.leader, paths.depth + 1 FROM scope JOIN paths ON paths.official = scope.member WHERE paths.depth < 50
        ),
        levels AS (SELECT paths.official, max(paths.depth) AS depth FROM paths GROUP BY paths.official),
        work AS (
            SELECT assignment_scores.official_id,
                sum(assignment_scores.assigned) AS assigned,
                sum(assignment_scores.completed) AS completed,
                sum(assignment_scores.on_time) AS on_time,
                sum(assignment_scores.quality) AS quality
            FROM kpi.assignment_scores
            WHERE assignment_scores.period_id = compute_scores.period
            GROUP BY assignment_scores.official_id
        ),
        general AS (
            SELECT general_scores.official_id, sum(coalesce(general_scores.confirmed_score, general_scores.self_score)) AS points
            FROM kpi.general_scores
            WHERE general_scores.period_id = compute_scores.period
            GROUP BY general_scores.official_id
        )
        SELECT active.id, active.unit_id, active.role, levels.depth,
            coalesce(work.assigned, 0) AS assigned,
            coalesce(work.completed, 0) AS completed,
            coalesce(work.on_time, 0) AS on_time,
            coalesce(work.quality, 0) AS quality,
            general.points AS general_points,
            leader_assessments.organizing,
            leader_assessments.unity,
            EXISTS (
                SELECT FROM kpi.absences
                WHERE absences.official_id = active.id
                    AND absences.year = span.year
                    AND absences.month BETWEEN
                        CASE WHEN span.kind = 'month' THEN span.number ELSE 3 * span.number - 2 END
                        AND CASE WHEN span.kind = 'month' THEN span.number ELSE 3 * span.number END
            ) AS absent,
            ARRAY(SELECT scope.member FROM scope WHERE scope.leader = active.id) AS members
        FROM active
        JOIN levels ON levels.official = active.id
        LEFT JOIN work ON work.official_id = active.id
        LEFT JOIN general ON general.official_id = active.id
        LEFT JOIN kpi.leader_assessments
            ON leader_assessments.period_id = compute_scores.period AND leader_assessments.official_id = active.id
        ORDER BY levels.depth, active.id
    LOOP
        result := NULL;
        result.official_id := person.id;
        result.unit_id := person.unit_id;
        result.role := person.role;
        result.absent := person.absent;
        result.assigned := person.assigned;
        result.completed := person.completed;
        result.on_time := person.on_time;
        result.quality := person.quality;
        result.general_points := person.general_points;
        IF person.assigned > 0 THEN
            result.a := person.completed / person.assigned;
            result.b := person.quality / person.assigned;
            result.c := person.on_time / person.assigned;
        END IF;
        IF person.role = 'staff' THEN
            result.result_rate := (result.a + result.b + result.c) / 3;
        ELSE
            members := person.members;
            missing := false;
            below := false;
            FOR i IN 1 .. coalesce(array_length(members, 1), 0) LOOP
                member_total := (totals ->> members[i]::text)::numeric;
                IF member_total IS NULL THEN
                    IF NOT coalesce((absentees ->> members[i]::text)::boolean, false) THEN
                        missing := true;
                    END IF;
                ELSIF member_total < config.pass_from THEN
                    below := true;
                END IF;
            END LOOP;
            result.d := CASE WHEN missing THEN NULL WHEN below THEN config.leader_reduced ELSE 1 END;
            result.dd := CASE person.organizing WHEN 'full' THEN 1 WHEN 'reduced' THEN config.leader_reduced END;
            result.e := CASE person.unity WHEN 'full' THEN 1 WHEN 'reduced' THEN config.leader_reduced END;
            result.result_rate := (result.a + result.b + result.c + result.d + result.dd + result.e) / 6;
        END IF;
        IF result.result_rate IS NOT NULL THEN
            result.result_points := least(result.result_rate * config.result_max, config.result_max);
        END IF;
        result.total := result.general_points + result.result_points;
        totals := totals || jsonb_build_object(person.id::text, result.total);
        absentees := absentees || jsonb_build_object(person.id::text, person.absent);
        RETURN NEXT result;
    END LOOP;
END
$$;

CREATE TABLE period_results (
    period_id integer NOT NULL REFERENCES periods (id),
    official_id integer NOT NULL REFERENCES officials (id),
    unit_id integer NOT NULL REFERENCES units (id),
    role text NOT NULL CHECK (role IN ('head', 'deputy', 'staff')),
    absent boolean NOT NULL,
    assigned numeric NOT NULL,
    completed numeric NOT NULL,
    on_time numeric NOT NULL,
    quality numeric NOT NULL,
    a numeric,
    b numeric,
    c numeric,
    d numeric,
    dd numeric,
    e numeric,
    result_rate numeric,
    result_points numeric,
    general_points numeric,
    total numeric,
    PRIMARY KEY (period_id, official_id)
);
CREATE TRIGGER append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON period_results
    FOR EACH STATEMENT EXECUTE FUNCTION core.append_only();
ALTER TABLE period_results ENABLE ALWAYS TRIGGER append_only;

CREATE FUNCTION guard_period_results() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF kpi.period_status(NEW.period_id) <> 'open' OR current_setting('kpi.closing', true) IS DISTINCT FROM NEW.period_id::text THEN
        RAISE EXCEPTION 'Kết quả của kỳ chỉ được ghi khi chốt kỳ bằng hàm close_period';
    END IF;
    RETURN NEW;
END
$$;
CREATE TRIGGER guard_period_results BEFORE INSERT ON period_results
    FOR EACH ROW EXECUTE FUNCTION guard_period_results();
ALTER TABLE period_results ENABLE ALWAYS TRIGGER guard_period_results;

CREATE FUNCTION guard_period_closing() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NEW.status = 'closed' AND OLD.status = 'open'
        AND current_setting('kpi.closing', true) IS DISTINCT FROM NEW.id::text THEN
        RAISE EXCEPTION 'Kỳ chỉ được chốt bằng hàm close_period';
    END IF;
    RETURN NEW;
END
$$;
CREATE TRIGGER guard_period_closing BEFORE UPDATE ON periods
    FOR EACH ROW EXECUTE FUNCTION guard_period_closing();
ALTER TABLE periods ENABLE ALWAYS TRIGGER guard_period_closing;

CREATE FUNCTION close_period(period integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    span kpi.periods;
    incomplete integer;
    closed integer;
BEGIN
    IF core.uid() IS NOT NULL AND NOT core.has_role('kpi.to-chuc-can-bo') THEN
        RAISE EXCEPTION 'Chỉ tổ chức cán bộ được tổng hợp và khóa kết quả của kỳ' USING ERRCODE = 'insufficient_privilege';
    END IF;
    SELECT * INTO span FROM kpi.periods WHERE periods.id = close_period.period FOR UPDATE;
    IF NOT FOUND OR span.status <> 'open' THEN
        RAISE EXCEPTION 'Kỳ % không có hoặc đã chốt', period;
    END IF;
    SELECT count(*) INTO incomplete FROM kpi.compute_scores(period) AS score WHERE score.total IS NULL AND NOT score.absent;
    IF incomplete > 0 THEN
        RAISE EXCEPTION 'Còn % công chức chưa đủ dữ liệu để tính điểm của kỳ', incomplete;
    END IF;
    EXECUTE format('SET LOCAL kpi.closing = %L', period);
    INSERT INTO kpi.period_results (
        period_id, official_id, unit_id, role, absent, assigned, completed, on_time, quality,
        a, b, c, d, dd, e, result_rate, result_points, general_points, total
    )
    SELECT period, score.official_id, score.unit_id, score.role, score.absent, score.assigned, score.completed, score.on_time,
        score.quality, score.a, score.b, score.c, score.d, score.dd, score.e, score.result_rate, score.result_points,
        score.general_points, score.total
    FROM kpi.compute_scores(period) AS score;
    GET DIAGNOSTICS closed = ROW_COUNT;
    UPDATE kpi.periods
    SET status = 'closed', closed_at = now(), closed_by = core.uid(), config_version_id = (kpi.current_config()).id
    WHERE periods.id = close_period.period;
    SET LOCAL kpi.closing = '';
    RETURN closed;
END
$$;

CREATE FUNCTION period_scores(period integer) RETURNS SETOF kpi.score
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF kpi.period_status(period) = 'open' THEN
        RETURN QUERY SELECT score.* FROM kpi.compute_scores(period) AS score WHERE score.official_id = ANY ((SELECT kpi.visible_officials())::integer[]);
    ELSE
        RETURN QUERY
        SELECT period_results.official_id, period_results.unit_id, period_results.role, period_results.absent,
            period_results.assigned, period_results.completed, period_results.on_time, period_results.quality,
            period_results.a, period_results.b, period_results.c, period_results.d, period_results.dd, period_results.e,
            period_results.result_rate, period_results.result_points, period_results.general_points, period_results.total
        FROM kpi.period_results
        WHERE period_results.period_id = period_scores.period AND period_results.official_id = ANY ((SELECT kpi.visible_officials())::integer[]);
    END IF;
END
$$;

CREATE FUNCTION average_results(year integer, first_number integer, last_number integer)
RETURNS TABLE (official_id integer, periods integer, average numeric)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT period_results.official_id, count(*)::integer, avg(period_results.total)
    FROM kpi.period_results
    JOIN kpi.periods ON periods.id = period_results.period_id
    WHERE periods.year = average_results.year
        AND periods.number BETWEEN first_number AND last_number
        AND period_results.total IS NOT NULL
        AND period_results.official_id = ANY ((SELECT kpi.visible_officials())::integer[])
    GROUP BY period_results.official_id
$$;

ALTER TABLE period_results ENABLE ROW LEVEL SECURITY;
CREATE POLICY viewer_reads ON period_results FOR SELECT USING (official_id = ANY ((SELECT kpi.visible_officials())::integer[]));
CREATE TRIGGER audit AFTER INSERT ON period_results FOR EACH ROW EXECUTE FUNCTION core.audit();

GRANT SELECT ON assignment_scores, period_results TO kpi_user;
REVOKE EXECUTE ON FUNCTION compute_scores(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION period_config(integer), period_scores(integer), average_results(integer, integer, integer), close_period(integer) TO kpi_user;
