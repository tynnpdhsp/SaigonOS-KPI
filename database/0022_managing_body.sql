-- SPDX-License-Identifier: Apache-2.0
ALTER TABLE units
    ADD COLUMN managed_by integer REFERENCES units (id),
    ADD CONSTRAINT units_managed_by_root CHECK (managed_by IS NULL OR (parent_id IS NULL AND managed_by <> id));
CREATE INDEX units_managed_by ON units (managed_by);

ALTER TABLE officials ALTER COLUMN job_position_id DROP NOT NULL;

CREATE FUNCTION is_managing(unit integer) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN EXISTS (SELECT FROM kpi.units WHERE units.managed_by = is_managing.unit);

CREATE FUNCTION check_unit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NEW.parent_id IS NOT NULL AND kpi.is_managing(NEW.parent_id) THEN
        RAISE EXCEPTION 'Cơ quan quản lý không có đơn vị con trong ứng dụng';
    END IF;
    IF TG_OP = 'UPDATE' AND (NEW.parent_id IS NOT NULL OR NEW.managed_by IS NOT NULL) AND kpi.is_managing(NEW.id) THEN
        RAISE EXCEPTION 'Cơ quan quản lý phải là đơn vị gốc và không do cơ quan khác quản lý';
    END IF;
    IF NEW.managed_by IS NOT NULL AND (
        EXISTS (
            SELECT FROM kpi.units
            WHERE units.id = NEW.managed_by AND (units.parent_id IS NOT NULL OR units.managed_by IS NOT NULL)
        )
        OR EXISTS (SELECT FROM kpi.units WHERE units.parent_id = NEW.managed_by)
        OR EXISTS (
            SELECT FROM kpi.officials
            WHERE officials.unit_id = NEW.managed_by AND (officials.role <> 'head' OR officials.job_position_id IS NOT NULL)
        )
    ) THEN
        RAISE EXCEPTION 'Cơ quan quản lý phải là đơn vị gốc, không có đơn vị con và chỉ có người đứng đầu';
    END IF;
    RETURN NEW;
END
$$;
CREATE TRIGGER check_unit BEFORE INSERT OR UPDATE OF parent_id, managed_by ON units
    FOR EACH ROW EXECUTE FUNCTION check_unit();

CREATE FUNCTION check_official_unit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF kpi.is_managing(NEW.unit_id) THEN
        IF NEW.role <> 'head' OR NEW.job_position_id IS NOT NULL THEN
            RAISE EXCEPTION 'Cơ quan quản lý chỉ có người đứng đầu, người này không có vị trí việc làm';
        END IF;
    ELSIF NEW.job_position_id IS NULL THEN
        RAISE EXCEPTION 'Công chức % chưa có vị trí việc làm', NEW.full_name;
    END IF;
    RETURN NEW;
END
$$;
CREATE TRIGGER check_official_unit BEFORE INSERT OR UPDATE OF unit_id, role, job_position_id ON officials
    FOR EACH ROW EXECUTE FUNCTION check_official_unit();

CREATE OR REPLACE FUNCTION evaluator_of(official integer) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN (
    SELECT head.id
    FROM kpi.officials AS target
    JOIN kpi.units AS unit ON unit.id = target.unit_id
    JOIN kpi.officials AS head
        ON head.unit_id = CASE WHEN target.role = 'head' THEN coalesce(unit.parent_id, unit.managed_by) ELSE unit.id END
        AND head.role = 'head'
        AND head.ended_on IS NULL
    WHERE target.id = evaluator_of.official AND head.id <> target.id
);

CREATE OR REPLACE FUNCTION can_evaluate(official integer) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN kpi.me() IS NOT NULL
    AND kpi.evaluator_of(official) = kpi.me()
    AND (core.has_role('kpi.truong-phong') OR core.has_role('kpi.lanh-dao') OR core.has_role('kpi.cap-tren'));

CREATE OR REPLACE FUNCTION acts_as_evaluator(official integer) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN kpi.can_evaluate(official);

CREATE OR REPLACE FUNCTION visible_officials() RETURNS integer[]
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN (
    WITH caller AS MATERIALIZED (
        SELECT kpi.me() AS id,
            core.has_role('kpi.to-chuc-can-bo') OR core.has_role('kpi.lanh-dao') AS everyone,
            core.has_role('kpi.truong-phong') AS heads,
            core.has_role('kpi.cap-tren') AS superior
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
        OR (caller.superior AND caller.id IS NOT NULL AND kpi.evaluator_of(target.id) = caller.id)
);

CREATE OR REPLACE FUNCTION active_in(official integer, period integer) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN EXISTS (
    SELECT FROM kpi.officials JOIN kpi.periods ON periods.id = active_in.period
    WHERE officials.id = active_in.official
        AND officials.started_on <= periods.due_to
        AND (officials.ended_on IS NULL OR officials.ended_on >= periods.due_from)
        AND NOT kpi.is_managing(officials.unit_id)
);

CREATE OR REPLACE FUNCTION compute_scores(period integer) RETURNS SETOF kpi.score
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
                AND NOT kpi.is_managing(officials.unit_id)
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

CREATE OR REPLACE FUNCTION close_blockers(period integer)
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
                WHEN kpi.evaluator_of(people.id) IS NULL THEN format('Phiếu của %s chưa có người đánh giá để xác nhận', people.full_name)
                ELSE format('Phiếu của %s đang chờ %s xác nhận', people.full_name, kpi.name_of(kpi.evaluator_of(people.id)))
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
