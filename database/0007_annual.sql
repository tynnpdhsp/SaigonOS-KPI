-- SPDX-License-Identifier: Apache-2.0
CREATE FUNCTION level_rank(level text) RETURNS integer
LANGUAGE sql IMMUTABLE
SET search_path = ''
RETURN CASE level WHEN 'excellent' THEN 4 WHEN 'good' THEN 3 WHEN 'pass' THEN 2 WHEN 'fail' THEN 1 END;

CREATE FUNCTION annual_proposals(year integer)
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
        SELECT period_results.official_id,
            count(*)::integer AS periods,
            sum(CASE WHEN periods.kind = 'month' THEN 1 ELSE 3 END)::integer AS months,
            avg(period_results.total) AS average
        FROM kpi.period_results
        JOIN kpi.periods ON periods.id = period_results.period_id
        WHERE periods.year = annual_proposals.year AND period_results.total IS NOT NULL
        GROUP BY period_results.official_id
    ),
    people AS (
        SELECT officials.id, officials.unit_id, officials.role, roots.root_id AS agency_id, job_positions.peer_group,
            coalesce(results.periods, 0) AS periods,
            coalesce(results.months, 0) AS months,
            results.average,
            EXISTS (
                SELECT FROM kpi.rating_conditions
                WHERE rating_conditions.official_id = officials.id AND rating_conditions.year = annual_proposals.year
            ) AS forced_fail,
            EXISTS (
                SELECT FROM kpi.absences
                WHERE absences.official_id = officials.id AND absences.year = annual_proposals.year
                    AND absences.reason IN ('sick', 'maternity')
            ) AS excused
        FROM kpi.officials
        JOIN kpi.job_positions ON job_positions.id = officials.job_position_id
        JOIN roots ON roots.unit_id = officials.unit_id
        LEFT JOIN results ON results.official_id = officials.id
        WHERE officials.started_on <= make_date(annual_proposals.year, 12, 31)
            AND (officials.ended_on IS NULL OR officials.ended_on >= make_date(annual_proposals.year, 1, 1))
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
            ON own_rating.unit_id = graded.unit_id AND own_rating.year = annual_proposals.year
        LEFT JOIN kpi.org_ratings AS agency_rating
            ON agency_rating.unit_id = graded.agency_id AND agency_rating.year = annual_proposals.year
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
        CASE
            WHEN NOT limited.eligible THEN NULL
            WHEN candidates.id IS NOT NULL AND candidates.ahead_or_equal > pools.allowed THEN 'good'
            ELSE limited.level
        END,
        coalesce(candidates.ahead_or_equal > pools.allowed, false),
        coalesce(candidates.ahead_or_equal > pools.allowed AND candidates.position <= pools.allowed, false),
        coalesce(limited.above_org, false)
    FROM limited
    JOIN pools ON pools.agency_id = limited.agency_id AND pools.peer_group = limited.peer_group
    LEFT JOIN candidates ON candidates.id = limited.id
    WHERE limited.id = ANY ((SELECT kpi.visible_officials())::integer[])
    ORDER BY limited.agency_id, limited.peer_group, limited.average DESC NULLS LAST, limited.id;
END
$$;

CREATE TABLE annual_ratings (
    official_id integer NOT NULL REFERENCES officials (id),
    year integer NOT NULL CHECK (year BETWEEN 2000 AND 2100),
    version smallint NOT NULL,
    average numeric,
    months integer,
    self_level text CHECK (self_level IN ('excellent', 'good', 'pass', 'fail')),
    level text NOT NULL CHECK (level IN ('excellent', 'good', 'pass', 'fail')),
    handling text CHECK (length(handling) <= 4000),
    note text CHECK (length(note) <= 4000),
    decision_number text NOT NULL CHECK (decision_number = btrim(decision_number) AND length(decision_number) BETWEEN 1 AND 50),
    decision_date date NOT NULL,
    decided_by integer REFERENCES officials (id),
    decided_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (official_id, year, version),
    CHECK (decision_date >= make_date(year, 1, 1))
);
CREATE TRIGGER append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON annual_ratings
    FOR EACH STATEMENT EXECUTE FUNCTION core.append_only();
ALTER TABLE annual_ratings ENABLE ALWAYS TRIGGER append_only;

CREATE FUNCTION prepare_annual_rating() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF kpi.me() IS NOT NULL AND kpi.me() = NEW.official_id THEN
        RAISE EXCEPTION 'Không tự quyết định xếp loại của mình';
    END IF;
    NEW.version := coalesce(
        (SELECT max(annual_ratings.version) FROM kpi.annual_ratings
         WHERE annual_ratings.official_id = NEW.official_id AND annual_ratings.year = NEW.year), 0) + 1;
    NEW.decided_by := coalesce(kpi.me(), NEW.decided_by);
    NEW.decided_at := now();
    RETURN NEW;
END
$$;
CREATE TRIGGER prepare_annual_rating BEFORE INSERT ON annual_ratings
    FOR EACH ROW EXECUTE FUNCTION prepare_annual_rating();

CREATE TABLE appeals (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    official_id integer NOT NULL REFERENCES officials (id),
    period_id integer REFERENCES periods (id),
    year integer CHECK (year BETWEEN 2000 AND 2100),
    content text NOT NULL CHECK (content = btrim(content) AND length(content) BETWEEN 1 AND 4000),
    received_on date NOT NULL DEFAULT current_date,
    due_on date NOT NULL,
    status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'accepted', 'rejected')),
    response text CHECK (length(response) <= 4000),
    responded_by integer REFERENCES officials (id),
    responded_at timestamptz,
    CHECK ((period_id IS NULL) <> (year IS NULL)),
    CHECK ((status = 'open') = (responded_at IS NULL))
);

CREATE FUNCTION prepare_appeal() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        NEW.due_on := kpi.add_working_days(NEW.received_on, (kpi.current_config()).appeal_days);
        RETURN NEW;
    END IF;
    IF OLD.status <> 'open' THEN
        RAISE EXCEPTION 'Kiến nghị đã được giải quyết';
    END IF;
    IF (NEW.official_id, NEW.period_id, NEW.year, NEW.content, NEW.received_on, NEW.due_on)
        IS DISTINCT FROM (OLD.official_id, OLD.period_id, OLD.year, OLD.content, OLD.received_on, OLD.due_on) THEN
        RAISE EXCEPTION 'Không sửa được nội dung hay hạn của kiến nghị';
    END IF;
    IF NEW.status <> 'open' THEN
        IF NOT kpi.long_enough(NEW.response) THEN
            RAISE EXCEPTION 'Trả lời kiến nghị phải dài ít nhất % ký tự', (kpi.current_config()).min_reason_length;
        END IF;
        NEW.responded_by := coalesce(kpi.me(), NEW.responded_by);
        NEW.responded_at := now();
    END IF;
    RETURN NEW;
END
$$;
CREATE TRIGGER prepare_appeal BEFORE INSERT OR UPDATE ON appeals
    FOR EACH ROW EXECUTE FUNCTION prepare_appeal();

ALTER TABLE annual_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE appeals ENABLE ROW LEVEL SECURITY;
CREATE POLICY viewer_reads ON annual_ratings FOR SELECT USING (official_id = ANY ((SELECT kpi.visible_officials())::integer[]));
CREATE POLICY leader_decides ON annual_ratings FOR INSERT WITH CHECK (core.has_role('kpi.lanh-dao'));
CREATE POLICY viewer_reads ON appeals FOR SELECT USING (official_id = ANY ((SELECT kpi.visible_officials())::integer[]));
CREATE POLICY self_appeals ON appeals FOR INSERT WITH CHECK (official_id = kpi.me());
CREATE POLICY rater_answers ON appeals FOR UPDATE
    USING (kpi.acts_as_evaluator(official_id) OR core.has_role('kpi.lanh-dao'))
    WITH CHECK (kpi.acts_as_evaluator(official_id) OR core.has_role('kpi.lanh-dao'));

CREATE TRIGGER audit AFTER INSERT ON annual_ratings FOR EACH ROW EXECUTE FUNCTION core.audit();
CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON appeals FOR EACH ROW EXECUTE FUNCTION core.audit();

GRANT SELECT, INSERT ON annual_ratings TO kpi_user;
GRANT SELECT, INSERT, UPDATE ON appeals TO kpi_user;
GRANT USAGE ON SEQUENCE appeals_id_seq TO kpi_user;
GRANT EXECUTE ON FUNCTION annual_proposals(integer) TO kpi_user;
