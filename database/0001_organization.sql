-- SPDX-License-Identifier: Apache-2.0
CREATE TABLE units (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    parent_id integer REFERENCES units (id),
    code text NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9][A-Z0-9._-]{0,31}$'),
    name text NOT NULL CHECK (name = btrim(name) AND length(name) BETWEEN 1 AND 200),
    CHECK (parent_id IS DISTINCT FROM id)
);
CREATE INDEX units_parent ON units (parent_id);

CREATE TABLE job_positions (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code text NOT NULL UNIQUE CHECK (code = btrim(code) AND length(code) BETWEEN 1 AND 50),
    name text NOT NULL CHECK (name = btrim(name) AND length(name) BETWEEN 1 AND 200),
    peer_group text NOT NULL CHECK (peer_group ~ '^[a-z][a-z0-9-]{0,49}$')
);

CREATE TABLE officials (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id text UNIQUE CHECK (user_id = btrim(user_id) AND length(user_id) BETWEEN 1 AND 255),
    full_name text NOT NULL CHECK (full_name = btrim(full_name) AND length(full_name) BETWEEN 1 AND 100),
    unit_id integer NOT NULL REFERENCES units (id),
    job_position_id integer NOT NULL REFERENCES job_positions (id),
    title text NOT NULL CHECK (title = btrim(title) AND length(title) BETWEEN 1 AND 100),
    role text NOT NULL CHECK (role IN ('head', 'deputy', 'staff')),
    started_on date NOT NULL,
    ended_on date,
    CHECK (ended_on IS NULL OR ended_on >= started_on)
);
CREATE INDEX officials_unit ON officials (unit_id);
CREATE UNIQUE INDEX officials_one_head ON officials (unit_id) WHERE role = 'head' AND ended_on IS NULL;

CREATE TABLE supervision (
    deputy_id integer NOT NULL REFERENCES officials (id),
    official_id integer NOT NULL REFERENCES officials (id),
    PRIMARY KEY (deputy_id, official_id),
    CHECK (deputy_id <> official_id)
);
CREATE INDEX supervision_official ON supervision (official_id);

CREATE FUNCTION in_subtree(unit integer, root integer) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN EXISTS (
    WITH RECURSIVE chain (id, parent_id) AS (
        SELECT units.id, units.parent_id FROM kpi.units WHERE units.id = in_subtree.unit
        UNION
        SELECT parent.id, parent.parent_id FROM kpi.units AS parent JOIN chain ON parent.id = chain.parent_id
    )
    SELECT FROM chain WHERE chain.id = in_subtree.root
);

CREATE FUNCTION me() RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN (
    SELECT officials.id FROM kpi.officials
    WHERE officials.user_id = (SELECT core.uid())
        AND (officials.ended_on IS NULL OR officials.ended_on >= current_date)
);

CREATE FUNCTION evaluator_of(official integer) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN (
    SELECT head.id
    FROM kpi.officials AS target
    JOIN kpi.units AS unit ON unit.id = target.unit_id
    JOIN kpi.officials AS head
        ON head.unit_id = CASE WHEN target.role = 'head' THEN unit.parent_id ELSE unit.id END
        AND head.role = 'head'
        AND head.ended_on IS NULL
    WHERE target.id = evaluator_of.official AND head.id <> target.id
);

CREATE FUNCTION visible_officials() RETURNS integer[]
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN (
    WITH caller AS MATERIALIZED (
        SELECT kpi.me() AS id,
            core.has_role('kpi.to-chuc-can-bo') OR core.has_role('kpi.lanh-dao') AS everyone,
            core.has_role('kpi.truong-phong') AS heads
    )
    SELECT coalesce(array_agg(target.id ORDER BY target.id), '{}')
    FROM kpi.officials AS target, caller
    WHERE target.id = caller.id
        OR caller.everyone
        OR (
            caller.heads
            AND EXISTS (
                SELECT FROM kpi.officials AS head
                WHERE head.id = caller.id AND head.role = 'head' AND kpi.in_subtree(target.unit_id, head.unit_id)
            )
        )
);

CREATE FUNCTION can_evaluate(official integer) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN kpi.me() IS NOT NULL
    AND kpi.evaluator_of(official) = kpi.me()
    AND (core.has_role('kpi.truong-phong') OR core.has_role('kpi.lanh-dao'));

CREATE FUNCTION acts_as_evaluator(official integer) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN kpi.can_evaluate(official)
    OR (
        core.has_role('kpi.to-chuc-can-bo')
        AND kpi.me() IS NOT NULL
        AND official IS DISTINCT FROM kpi.me()
        AND kpi.evaluator_of(official) IS NULL
    );

CREATE FUNCTION check_supervision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    deputy kpi.officials;
    target kpi.officials;
BEGIN
    SELECT * INTO deputy FROM kpi.officials WHERE officials.id = NEW.deputy_id;
    SELECT * INTO target FROM kpi.officials WHERE officials.id = NEW.official_id;
    IF deputy.role <> 'deputy' THEN
        RAISE EXCEPTION 'Chỉ cấp phó mới được phân công phụ trách công chức khác';
    END IF;
    IF NOT kpi.in_subtree(target.unit_id, deputy.unit_id) THEN
        RAISE EXCEPTION 'Cấp phó chỉ phụ trách công chức thuộc đơn vị của mình';
    END IF;
    IF target.unit_id = deputy.unit_id AND target.role <> 'staff' THEN
        RAISE EXCEPTION 'Cấp phó không phụ trách người đứng đầu hay cấp phó khác của cùng đơn vị';
    END IF;
    RETURN NEW;
END
$$;
CREATE TRIGGER check_supervision BEFORE INSERT OR UPDATE ON supervision
    FOR EACH ROW EXECUTE FUNCTION check_supervision();

ALTER TABLE units ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE officials ENABLE ROW LEVEL SECURITY;
ALTER TABLE supervision ENABLE ROW LEVEL SECURITY;
CREATE POLICY everyone_reads ON units FOR SELECT USING (true);
CREATE POLICY everyone_reads ON job_positions FOR SELECT USING (true);
CREATE POLICY everyone_reads ON officials FOR SELECT USING (true);
CREATE POLICY everyone_reads ON supervision FOR SELECT USING (true);

CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON units FOR EACH ROW EXECUTE FUNCTION core.audit();
CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON job_positions FOR EACH ROW EXECUTE FUNCTION core.audit();
CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON officials FOR EACH ROW EXECUTE FUNCTION core.audit();
CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON supervision FOR EACH ROW EXECUTE FUNCTION core.audit();

GRANT SELECT ON units, job_positions, officials, supervision TO kpi_user;
GRANT EXECUTE ON FUNCTION me(), visible_officials(), can_evaluate(integer), acts_as_evaluator(integer) TO kpi_user;
