-- SPDX-License-Identifier: Apache-2.0
CREATE TABLE result_revisions (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    period_id integer NOT NULL,
    official_id integer NOT NULL,
    version smallint NOT NULL CHECK (version >= 2),
    appeal_id integer NOT NULL UNIQUE REFERENCES appeals (id),
    general_points numeric NOT NULL CHECK (general_points >= 0),
    result_points numeric NOT NULL CHECK (result_points >= 0),
    total numeric NOT NULL,
    score_level text NOT NULL CHECK (score_level IN ('excellent', 'good', 'pass', 'fail')),
    reason text NOT NULL CHECK (length(reason) <= 4000),
    decided_by integer REFERENCES officials (id),
    decided_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (period_id, official_id, version),
    FOREIGN KEY (period_id, official_id) REFERENCES period_results (period_id, official_id),
    CHECK (total = general_points + result_points)
);
CREATE TRIGGER append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON result_revisions
    FOR EACH STATEMENT EXECUTE FUNCTION core.append_only();
ALTER TABLE result_revisions ENABLE ALWAYS TRIGGER append_only;

CREATE FUNCTION prepare_result_revision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    item kpi.appeals;
    config kpi.config_versions := kpi.period_config(NEW.period_id);
BEGIN
    SELECT * INTO item FROM kpi.appeals WHERE appeals.id = NEW.appeal_id;
    IF current_setting('kpi.revising', true) IS DISTINCT FROM NEW.appeal_id::text
        OR (item.official_id, item.period_id) IS DISTINCT FROM (NEW.official_id, NEW.period_id) THEN
        RAISE EXCEPTION 'Kết quả của tháng đã khóa chỉ được thay khi giải quyết kiến nghị bằng hàm decide_appeal';
    END IF;
    IF NEW.general_points > config.general_max OR NEW.result_points > config.result_max THEN
        RAISE EXCEPTION 'Điểm tiêu chí chung tối đa %, điểm tiêu chí kết quả tối đa %', kpi.amount(config.general_max), kpi.amount(config.result_max);
    END IF;
    NEW.version := coalesce(
        (SELECT max(result_revisions.version) FROM kpi.result_revisions
         WHERE result_revisions.period_id = NEW.period_id AND result_revisions.official_id = NEW.official_id),
        1
    ) + 1;
    NEW.total := NEW.general_points + NEW.result_points;
    NEW.score_level := kpi.score_level(NEW.total, config);
    IF NOT kpi.by_flow() THEN
        NEW.decided_by := kpi.me();
        NEW.decided_at := now();
    END IF;
    RETURN NEW;
END
$$;
CREATE TRIGGER prepare_result_revision BEFORE INSERT ON result_revisions
    FOR EACH ROW EXECUTE FUNCTION prepare_result_revision();
ALTER TABLE result_revisions ENABLE ALWAYS TRIGGER prepare_result_revision;

ALTER TABLE annual_ratings ADD COLUMN appeal_id integer UNIQUE REFERENCES appeals (id);

CREATE FUNCTION guard_rating_appeal() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NEW.appeal_id IS NOT NULL AND (
        current_setting('kpi.revising', true) IS DISTINCT FROM NEW.appeal_id::text
        OR NOT EXISTS (
            SELECT FROM kpi.appeals
            WHERE appeals.id = NEW.appeal_id AND appeals.official_id = NEW.official_id AND appeals.year = NEW.year
        )
    ) THEN
        RAISE EXCEPTION 'Quyết định gắn với kiến nghị chỉ được ghi khi giải quyết kiến nghị bằng hàm decide_appeal';
    END IF;
    RETURN NEW;
END
$$;
CREATE TRIGGER guard_rating_appeal BEFORE INSERT ON annual_ratings
    FOR EACH ROW EXECUTE FUNCTION guard_rating_appeal();
ALTER TABLE annual_ratings ENABLE ALWAYS TRIGGER guard_rating_appeal;

CREATE VIEW current_results WITH (security_invoker = true) AS
SELECT r.period_id,
    r.official_id,
    r.unit_id,
    r.role,
    r.absent,
    r.assigned,
    r.completed,
    r.on_time,
    r.quality,
    r.a,
    r.b,
    r.c,
    r.d,
    r.dd,
    r.e,
    r.result_rate,
    coalesce(latest.result_points, r.result_points) AS result_points,
    coalesce(latest.general_points, r.general_points) AS general_points,
    coalesce(latest.total, r.total) AS total,
    coalesce(latest.score_level, r.score_level) AS score_level,
    coalesce(latest.version, 1) AS version,
    latest.id AS revision_id
FROM kpi.period_results AS r
LEFT JOIN LATERAL (
    SELECT result_revisions.id, result_revisions.version, result_revisions.general_points, result_revisions.result_points,
        result_revisions.total, result_revisions.score_level
    FROM kpi.result_revisions
    WHERE result_revisions.period_id = r.period_id AND result_revisions.official_id = r.official_id
    ORDER BY result_revisions.version DESC
    LIMIT 1
) AS latest ON true;

CREATE VIEW revision_snapshot AS
SELECT result_revisions.id AS revision_id,
    result_revisions.appeal_id,
    result_revisions.period_id,
    periods.kind AS period_kind,
    periods.year,
    periods.number,
    result_revisions.official_id,
    result_revisions.version,
    result_revisions.general_points,
    result_revisions.result_points,
    result_revisions.total,
    result_revisions.score_level,
    result_revisions.reason,
    result_revisions.decided_by,
    result_revisions.decided_at
FROM kpi.result_revisions
JOIN kpi.periods ON periods.id = result_revisions.period_id;

CREATE OR REPLACE FUNCTION period_scores(period integer) RETURNS SETOF kpi.score
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF kpi.period_status(period) = 'open' THEN
        RETURN QUERY SELECT score.* FROM kpi.compute_scores(period) AS score WHERE score.official_id = ANY ((SELECT kpi.visible_officials())::integer[]);
    ELSE
        RETURN QUERY
        SELECT r.official_id, r.unit_id, r.role, r.absent, r.assigned, r.completed, r.on_time, r.quality,
            r.a, r.b, r.c, r.d, r.dd, r.e, r.result_rate, r.result_points, r.general_points, r.total
        FROM kpi.current_results AS r
        WHERE r.period_id = period_scores.period AND r.official_id = ANY ((SELECT kpi.visible_officials())::integer[]);
    END IF;
END
$$;

CREATE OR REPLACE FUNCTION average_results(year integer, first_number integer, last_number integer)
RETURNS TABLE (official_id integer, periods integer, average numeric)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT r.official_id, count(*)::integer, avg(r.total)
    FROM kpi.current_results AS r
    JOIN kpi.periods ON periods.id = r.period_id
    WHERE periods.year = average_results.year
        AND periods.number BETWEEN first_number AND last_number
        AND r.total IS NOT NULL
        AND r.official_id = ANY ((SELECT kpi.visible_officials())::integer[])
    GROUP BY r.official_id
$$;

CREATE OR REPLACE FUNCTION results_summary(year integer)
RETURNS TABLE (official_id integer, part text, number integer, average numeric, months integer, expected integer)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
    WITH closed AS (
        SELECT r.official_id, periods.kind, periods.number, r.total
        FROM kpi.current_results AS r
        JOIN kpi.periods ON periods.id = r.period_id
        WHERE periods.year = results_summary.year
            AND periods.status = 'closed'
            AND r.total IS NOT NULL
            AND r.official_id = ANY ((SELECT kpi.visible_officials())::integer[])
    ),
    parts (kind, part, number, first_number, last_number) AS (
        SELECT 'month', 'month', month, month, month FROM generate_series(1, 12) AS month
        UNION ALL
        SELECT 'month', 'quarter', quarter, 3 * quarter - 2, 3 * quarter FROM generate_series(1, 4) AS quarter
        UNION ALL
        SELECT 'month', 'half', half, 6 * half - 5, 6 * half FROM generate_series(1, 2) AS half
        UNION ALL
        SELECT 'month', 'year', 1, 1, 12
        UNION ALL
        SELECT 'quarter', 'quarter', quarter, quarter, quarter FROM generate_series(1, 4) AS quarter
        UNION ALL
        SELECT 'quarter', 'half', half, 2 * half - 1, 2 * half FROM generate_series(1, 2) AS half
        UNION ALL
        SELECT 'quarter', 'year', 1, 1, 4
    )
    SELECT closed.official_id, parts.part, parts.number, avg(closed.total), count(*)::integer,
        parts.last_number - parts.first_number + 1
    FROM closed
    JOIN parts ON parts.kind = closed.kind AND closed.number BETWEEN parts.first_number AND parts.last_number
    GROUP BY closed.official_id, parts.part, parts.number, parts.first_number, parts.last_number
    ORDER BY closed.official_id, parts.part, parts.number
$$;

CREATE OR REPLACE FUNCTION results_of(period integer)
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
        FROM kpi.current_results AS r
        WHERE r.period_id = results_of.period;
    ELSE
        RETURN QUERY
        SELECT s.official_id, s.unit_id, s.role, s.absent, s.assigned, s.completed, s.a, s.b, s.c, s.d, s.dd, s.e,
            s.result_points, s.general_points, s.total, kpi.score_level(s.total, kpi.period_config(results_of.period))
        FROM kpi.compute_scores(results_of.period) AS s;
    END IF;
END
$$;

CREATE FUNCTION annual_levels(year integer)
RETURNS TABLE (
    official_id integer,
    agency_id integer,
    peer_group text,
    periods integer,
    months integer,
    average numeric,
    eligible boolean,
    forced_fail boolean,
    raw_level text,
    proposed_level text,
    capped boolean,
    tied boolean,
    limited_by_org boolean,
    allowed integer
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
    config kpi.config_versions := kpi.current_config();
BEGIN
    RETURN QUERY
    WITH RECURSIVE roots (unit_id, root_id) AS (
        SELECT units.id, units.id FROM kpi.units WHERE units.parent_id IS NULL
        UNION ALL
        SELECT child.id, roots.root_id FROM kpi.units AS child JOIN roots ON child.parent_id = roots.unit_id
    ),
    results AS (
        SELECT current_results.official_id,
            count(*)::integer AS periods,
            sum(CASE WHEN periods.kind = 'month' THEN 1 ELSE 3 END)::integer AS months,
            avg(current_results.total) AS average
        FROM kpi.current_results
        JOIN kpi.periods ON periods.id = current_results.period_id
        WHERE periods.year = annual_levels.year AND current_results.total IS NOT NULL
        GROUP BY current_results.official_id
    ),
    people AS (
        SELECT officials.id, officials.unit_id, officials.role, roots.root_id AS agency_id, job_positions.peer_group,
            coalesce(results.periods, 0) AS periods,
            coalesce(results.months, 0) AS months,
            results.average,
            EXISTS (
                SELECT FROM kpi.rating_conditions
                WHERE rating_conditions.official_id = officials.id AND rating_conditions.year = annual_levels.year
            ) AS forced_fail,
            EXISTS (
                SELECT FROM kpi.absences
                WHERE absences.official_id = officials.id AND absences.year = annual_levels.year
                    AND absences.reason IN ('sick', 'maternity')
            ) AS excused
        FROM kpi.officials
        JOIN kpi.job_positions ON job_positions.id = officials.job_position_id
        JOIN roots ON roots.unit_id = officials.unit_id
        LEFT JOIN results ON results.official_id = officials.id
        WHERE officials.started_on <= make_date(annual_levels.year, 12, 31)
            AND (officials.ended_on IS NULL OR officials.ended_on >= make_date(annual_levels.year, 1, 1))
    ),
    graded AS (
        SELECT people.*,
            people.months >= config.min_months OR (people.months > 0 AND people.excused) AS eligible,
            CASE
                WHEN people.forced_fail THEN 'fail'
                WHEN people.average >= config.excellent_from THEN 'excellent'
                WHEN people.average >= config.good_from THEN 'good'
                WHEN people.average >= config.pass_from THEN 'pass'
                ELSE 'fail'
            END AS raw_level
        FROM people
    ),
    limited AS (
        SELECT graded.*,
            coalesce(agency_rating.outstanding, false) AS outstanding,
            graded.role = 'head' AND kpi.level_rank(graded.raw_level) > kpi.level_rank(own_rating.level) AS above_org,
            CASE
                WHEN graded.role = 'head' AND kpi.level_rank(graded.raw_level) > kpi.level_rank(own_rating.level) THEN own_rating.level
                ELSE graded.raw_level
            END AS level
        FROM graded
        LEFT JOIN kpi.org_ratings AS own_rating
            ON own_rating.unit_id = graded.unit_id AND own_rating.year = annual_levels.year
        LEFT JOIN kpi.org_ratings AS agency_rating
            ON agency_rating.unit_id = graded.agency_id AND agency_rating.year = annual_levels.year
    ),
    pools AS (
        SELECT limited.agency_id, limited.peer_group,
            floor(
                count(*) FILTER (WHERE limited.eligible AND limited.level IN ('excellent', 'good'))
                * max(CASE WHEN limited.outstanding THEN config.excellent_cap_outstanding ELSE config.excellent_cap END)
                / (1 + max(CASE WHEN limited.outstanding THEN config.excellent_cap_outstanding ELSE config.excellent_cap END))
            )::integer AS allowed
        FROM limited
        GROUP BY limited.agency_id, limited.peer_group
    ),
    candidates AS (
        SELECT limited.id,
            rank() OVER pool AS position,
            count(*) OVER (pool RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS ahead_or_equal
        FROM limited
        WHERE limited.eligible AND limited.level = 'excellent'
        WINDOW pool AS (PARTITION BY limited.agency_id, limited.peer_group ORDER BY limited.average DESC)
    )
    SELECT limited.id, limited.agency_id, limited.peer_group, limited.periods, limited.months, limited.average,
        limited.eligible, limited.forced_fail,
        CASE WHEN limited.eligible THEN limited.level END,
        CASE
            WHEN NOT limited.eligible THEN NULL
            WHEN candidates.id IS NOT NULL AND candidates.ahead_or_equal > pools.allowed THEN 'good'
            ELSE limited.level
        END,
        coalesce(candidates.ahead_or_equal > pools.allowed, false),
        coalesce(candidates.ahead_or_equal > pools.allowed AND candidates.position <= pools.allowed, false),
        coalesce(limited.above_org, false),
        pools.allowed
    FROM limited
    JOIN pools ON pools.agency_id = limited.agency_id AND pools.peer_group = limited.peer_group
    LEFT JOIN candidates ON candidates.id = limited.id
    ORDER BY limited.agency_id, limited.peer_group, limited.average DESC NULLS LAST, limited.id;
END
$$;

CREATE OR REPLACE FUNCTION annual_proposals(year integer)
RETURNS TABLE (
    official_id integer,
    agency_id integer,
    peer_group text,
    periods integer,
    months integer,
    average numeric,
    eligible boolean,
    forced_fail boolean,
    proposed_level text,
    capped boolean,
    tied boolean,
    limited_by_org boolean
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT levels.official_id, levels.agency_id, levels.peer_group, levels.periods, levels.months, levels.average,
        levels.eligible, levels.forced_fail, levels.proposed_level, levels.capped, levels.tied, levels.limited_by_org
    FROM kpi.annual_levels(annual_proposals.year) AS levels
    WHERE levels.official_id = ANY ((SELECT kpi.visible_officials())::integer[])
    ORDER BY levels.agency_id, levels.peer_group, levels.average DESC NULLS LAST, levels.official_id
$$;

CREATE FUNCTION decide_appeal(
    appeal integer,
    accepted boolean,
    response text,
    general_points numeric DEFAULT NULL,
    result_points numeric DEFAULT NULL,
    level text DEFAULT NULL,
    decision_number text DEFAULT NULL,
    decision_date date DEFAULT NULL,
    handling text DEFAULT NULL
) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    item kpi.appeals;
    standing record;
    resolver integer;
    allowed boolean;
BEGIN
    SELECT * INTO item FROM kpi.appeals WHERE appeals.id = decide_appeal.appeal FOR UPDATE;
    IF item.id IS NULL OR NOT item.official_id = ANY ((SELECT kpi.visible_officials())::integer[]) THEN
        RAISE EXCEPTION 'Không có kiến nghị số %', appeal USING ERRCODE = 'PT404';
    END IF;
    resolver := kpi.appeal_resolver(item.official_id, item.period_id);
    allowed := CASE WHEN item.period_id IS NOT NULL THEN kpi.can_evaluate(item.official_id) ELSE kpi.can_rate(item.official_id) END;
    IF NOT allowed THEN
        RAISE EXCEPTION 'Chỉ % giải quyết được kiến nghị này', coalesce(kpi.name_of(resolver), 'người có thẩm quyền')
            USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF item.status <> 'open' THEN
        RAISE EXCEPTION 'Kiến nghị số % đã được giải quyết', item.id USING ERRCODE = 'PT409';
    END IF;
    IF accepted IS NULL THEN
        RAISE EXCEPTION 'Phải chọn chấp nhận hoặc không chấp nhận kiến nghị';
    END IF;
    IF accepted AND item.period_id IS NOT NULL THEN
        IF general_points IS NULL OR result_points IS NULL THEN
            RAISE EXCEPTION 'Chấp nhận kiến nghị về kết quả tháng phải ghi điểm tiêu chí chung và điểm tiêu chí kết quả mới';
        END IF;
        SELECT current_results.general_points, current_results.result_points INTO standing
        FROM kpi.current_results
        WHERE current_results.period_id = item.period_id AND current_results.official_id = item.official_id;
        IF (standing.general_points, standing.result_points) = (general_points, result_points) THEN
            RAISE EXCEPTION 'Điểm mới giống kết quả hiện hành. Nếu giữ nguyên kết quả thì chọn không chấp nhận kiến nghị';
        END IF;
    ELSIF accepted AND (level IS NULL OR decision_number IS NULL OR decision_date IS NULL) THEN
        RAISE EXCEPTION 'Chấp nhận kiến nghị về xếp loại năm phải ghi mức mới, số và ngày ký của quyết định thay thế';
    END IF;
    UPDATE kpi.appeals
    SET status = CASE WHEN accepted THEN 'accepted' ELSE 'rejected' END, response = decide_appeal.response
    WHERE appeals.id = item.id
    RETURNING * INTO item;
    IF accepted THEN
        EXECUTE format('SET LOCAL kpi.revising = %L', item.id);
        IF item.period_id IS NOT NULL THEN
            INSERT INTO kpi.result_revisions (period_id, official_id, version, appeal_id, general_points, result_points, total, score_level, reason)
            VALUES (item.period_id, item.official_id, 2, item.id, general_points, result_points, 0, 'fail', item.response);
        ELSE
            INSERT INTO kpi.annual_ratings (official_id, year, version, level, handling, note, decision_number, decision_date, appeal_id)
            VALUES (item.official_id, item.year, 0, level, handling, item.response, decision_number, decision_date, item.id);
        END IF;
        SET LOCAL kpi.revising = '';
    END IF;
    PERFORM kpi.send_notice(
        item.official_id,
        'appeal:' || item.id || ':decided',
        format('Kiến nghị số %s đã được giải quyết', item.id),
        kpi.appeal_link(item.id),
        false,
        format(
            'Kiến nghị về %s %s. Trả lời của %s: %s',
            kpi.appeal_subject(item),
            CASE WHEN accepted THEN 'được chấp nhận' ELSE 'không được chấp nhận' END,
            kpi.name_of(item.responded_by),
            item.response
        )
    );
    PERFORM kpi.publish_change(ARRAY[item.official_id, resolver], jsonb_build_object('appeal', item.id));
    RETURN item.id;
END
$$;

ALTER TABLE result_revisions ENABLE ROW LEVEL SECURITY;
CREATE POLICY viewer_reads ON result_revisions FOR SELECT USING (official_id = ANY ((SELECT kpi.visible_officials())::integer[]));
CREATE TRIGGER audit AFTER INSERT ON result_revisions FOR EACH ROW EXECUTE FUNCTION core.audit();

GRANT SELECT ON result_revisions, current_results TO kpi_user;
REVOKE EXECUTE ON FUNCTION annual_levels(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION decide_appeal(integer, boolean, text, numeric, numeric, text, text, date, text) TO kpi_user;
