-- SPDX-License-Identifier: Apache-2.0
CREATE FUNCTION period_label(period integer) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN (
    SELECT CASE periods.kind WHEN 'month' THEN 'tháng ' ELSE 'quý ' END || periods.number || '/' || periods.year
    FROM kpi.periods WHERE periods.id = period_label.period
);

CREATE FUNCTION absent_in(official integer, period integer) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN EXISTS (
    SELECT FROM kpi.absences JOIN kpi.periods ON periods.id = absent_in.period
    WHERE absences.official_id = absent_in.official
        AND absences.year = periods.year
        AND absences.month BETWEEN
            CASE WHEN periods.kind = 'month' THEN periods.number ELSE 3 * periods.number - 2 END
            AND CASE WHEN periods.kind = 'month' THEN periods.number ELSE 3 * periods.number END
);

CREATE FUNCTION active_in(official integer, period integer) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN EXISTS (
    SELECT FROM kpi.officials JOIN kpi.periods ON periods.id = active_in.period
    WHERE officials.id = active_in.official
        AND officials.started_on <= periods.due_to
        AND (officials.ended_on IS NULL OR officials.ended_on >= periods.due_from)
);

CREATE FUNCTION needs_form(official integer, period integer) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN kpi.active_in(official, period)
    AND (
        NOT kpi.absent_in(official, period)
        OR EXISTS (
            SELECT FROM kpi.assignments
            WHERE assignments.period_id = needs_form.period AND assignments.official_id = needs_form.official
        )
    );

CREATE FUNCTION scope_members(official integer, period integer) RETURNS integer[]
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN (
    SELECT coalesce(array_agg(member.id ORDER BY member.id), '{}')
    FROM kpi.officials AS leader, kpi.officials AS member
    WHERE leader.id = scope_members.official
        AND member.id <> leader.id
        AND kpi.active_in(member.id, scope_members.period)
        AND (
            (leader.role = 'head' AND kpi.in_subtree(member.unit_id, leader.unit_id))
            OR (
                leader.role = 'deputy'
                AND EXISTS (
                    SELECT FROM kpi.supervision
                    WHERE supervision.deputy_id = leader.id AND supervision.official_id = member.id
                )
            )
        )
);

CREATE FUNCTION form_frozen(period integer, official integer) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN EXISTS (
    SELECT FROM kpi.monthly_forms
    WHERE monthly_forms.period_id = form_frozen.period
        AND monthly_forms.official_id = form_frozen.official
        AND monthly_forms.confirmed_at IS NOT NULL
);

CREATE FUNCTION form_blocker(period integer, official integer) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    item record;
    person kpi.officials;
BEGIN
    SELECT assignments.id, assignments.stage INTO item
    FROM kpi.assignments
    WHERE assignments.period_id = form_blocker.period
        AND assignments.official_id = form_blocker.official
        AND assignments.stage IN ('draft', 'submitted', 'unable')
    ORDER BY assignments.id
    LIMIT 1;
    IF FOUND THEN
        RETURN format('công việc số %s %s', item.id, kpi.stage_label(item.stage));
    END IF;
    SELECT work_requests.id INTO item
    FROM kpi.work_requests
    WHERE work_requests.period_id = form_blocker.period
        AND work_requests.official_id = form_blocker.official
        AND work_requests.status = 'pending'
    ORDER BY work_requests.id
    LIMIT 1;
    IF FOUND THEN
        RETURN format('đề xuất số %s chưa được duyệt', item.id);
    END IF;
    SELECT * INTO person FROM kpi.officials WHERE officials.id = form_blocker.official;
    IF person.role <> 'staff' THEN
        IF NOT EXISTS (
            SELECT FROM kpi.leader_assessments
            WHERE leader_assessments.period_id = form_blocker.period AND leader_assessments.official_id = form_blocker.official
        ) THEN
            RETURN 'người đánh giá chưa chấm điểm đ, e';
        END IF;
        SELECT member INTO item
        FROM unnest(kpi.scope_members(form_blocker.official, form_blocker.period)) AS member
        WHERE kpi.needs_form(member, form_blocker.period) AND NOT kpi.form_frozen(form_blocker.period, member)
        ORDER BY member
        LIMIT 1;
        IF FOUND THEN
            RETURN format('phiếu của %s, người trong phạm vi tính điểm d, chưa được xác nhận', kpi.name_of(item.member));
        END IF;
    END IF;
    RETURN NULL;
END
$$;

CREATE OR REPLACE FUNCTION guard_monthly_form() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    caller integer := kpi.me();
    span kpi.periods;
    sending boolean;
    confirming boolean;
    missing integer;
    blocker text;
BEGIN
    IF TG_OP = 'UPDATE' AND OLD.confirmed_at IS NOT NULL THEN
        RAISE EXCEPTION 'Phiếu đã được xác nhận nên không sửa được';
    END IF;
    IF TG_OP = 'UPDATE' AND (NEW.period_id, NEW.official_id) IS DISTINCT FROM (OLD.period_id, OLD.official_id) THEN
        RAISE EXCEPTION 'Không đổi được kỳ hay người của phiếu';
    END IF;
    sending := NEW.submitted_at IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.submitted_at IS NULL);
    confirming := NEW.confirmed_at IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.confirmed_at IS NULL);
    IF caller IS NOT NULL AND caller = NEW.official_id THEN
        IF TG_OP = 'UPDATE' AND OLD.submitted_at IS NOT NULL THEN
            RAISE EXCEPTION 'Phiếu đã gửi, chỉ sửa được khi người đánh giá trả lại';
        END IF;
        IF (NEW.reviewer_comment, NEW.confirmed_by, NEW.confirmed_at) IS DISTINCT FROM
            (CASE WHEN TG_OP = 'UPDATE' THEN OLD.reviewer_comment END, NULL::integer, NULL::timestamptz) THEN
            RAISE EXCEPTION 'Công chức không tự nhận xét hay xác nhận phiếu của mình';
        END IF;
        IF sending THEN
            NEW.submitted_at := now();
        END IF;
    ELSIF caller IS NOT NULL AND kpi.acts_as_evaluator(NEW.official_id) THEN
        IF TG_OP = 'INSERT' OR (NEW.strengths, NEW.weaknesses) IS DISTINCT FROM (OLD.strengths, OLD.weaknesses)
            OR (NEW.submitted_at IS DISTINCT FROM OLD.submitted_at AND NEW.submitted_at IS NOT NULL) THEN
            RAISE EXCEPTION 'Người đánh giá không lập hay sửa phần tự đánh giá của công chức';
        END IF;
        IF OLD.submitted_at IS NULL THEN
            RAISE EXCEPTION 'Công chức chưa gửi phiếu';
        END IF;
        IF NEW.submitted_at IS NULL AND NEW.confirmed_at IS NOT NULL THEN
            RAISE EXCEPTION 'Không vừa trả lại vừa xác nhận phiếu';
        END IF;
        IF confirming THEN
            NEW.confirmed_by := caller;
            NEW.confirmed_at := now();
        END IF;
    END IF;
    SELECT * INTO span FROM kpi.periods WHERE periods.id = NEW.period_id;
    IF sending THEN
        IF NEW.submitted_at::date < span.due_to THEN
            RAISE EXCEPTION 'Phiếu % chỉ gửi được từ ngày cuối của kỳ, ngày %', kpi.period_label(span.id), kpi.day_text(span.due_to);
        END IF;
        IF nullif(btrim(NEW.strengths), '') IS NULL OR nullif(btrim(NEW.weaknesses), '') IS NULL THEN
            RAISE EXCEPTION 'Phiếu phải ghi ưu điểm và hạn chế, khuyết điểm trước khi gửi';
        END IF;
        SELECT count(*) INTO missing
        FROM kpi.general_criteria
        WHERE NOT EXISTS (
            SELECT FROM kpi.general_scores
            WHERE general_scores.period_id = NEW.period_id
                AND general_scores.official_id = NEW.official_id
                AND general_scores.criterion = general_criteria.code
        );
        IF missing > 0 THEN
            RAISE EXCEPTION 'Phiếu còn % mục tiêu chí chung chưa tự chấm', missing;
        END IF;
    END IF;
    IF confirming THEN
        IF NEW.confirmed_at::date <= span.due_to THEN
            RAISE EXCEPTION 'Chỉ xác nhận được phiếu % sau ngày cuối của kỳ, ngày %', kpi.period_label(span.id), kpi.day_text(span.due_to);
        END IF;
        IF nullif(btrim(NEW.reviewer_comment), '') IS NULL THEN
            RAISE EXCEPTION 'Phải ghi ý kiến nhận xét trước khi xác nhận phiếu';
        END IF;
        IF NEW.confirmed_by IS NULL THEN
            RAISE EXCEPTION 'Phiếu được xác nhận phải ghi người xác nhận';
        END IF;
        blocker := kpi.form_blocker(NEW.period_id, NEW.official_id);
        IF blocker IS NOT NULL THEN
            RAISE EXCEPTION 'Chưa xác nhận được phiếu % của % vì %', kpi.period_label(span.id), kpi.name_of(NEW.official_id), blocker;
        END IF;
        DELETE FROM kpi.work_actions
        USING kpi.assignments
        WHERE work_actions.assignment_id = assignments.id
            AND assignments.period_id = NEW.period_id
            AND assignments.official_id = NEW.official_id
            AND work_actions.committed_at IS NULL
            AND work_actions.kind IN ('report', 'unable');
    END IF;
    RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION guard_general_score() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    caller integer := kpi.me();
    form kpi.monthly_forms;
    limit_points numeric := (SELECT general_criteria.max_points FROM kpi.general_criteria WHERE general_criteria.code = NEW.criterion);
BEGIN
    IF NEW.self_score > limit_points OR NEW.confirmed_score > limit_points THEN
        RAISE EXCEPTION 'Điểm vượt mức tối đa % của tiêu chí %', limit_points, NEW.criterion;
    END IF;
    IF NEW.confirmed_score IS NOT NULL AND NEW.confirmed_score <> NEW.self_score AND NOT kpi.long_enough(NEW.adjust_reason) THEN
        RAISE EXCEPTION 'Sửa điểm tự chấm phải ghi lý do dài ít nhất % ký tự', (kpi.current_config()).min_reason_length;
    END IF;
    SELECT * INTO form FROM kpi.monthly_forms
    WHERE monthly_forms.period_id = NEW.period_id AND monthly_forms.official_id = NEW.official_id;
    IF form.confirmed_at IS NOT NULL THEN
        RAISE EXCEPTION 'Phiếu đã được xác nhận nên không sửa được';
    END IF;
    IF caller IS NULL THEN
        RETURN NEW;
    END IF;
    IF caller = NEW.official_id THEN
        IF form.submitted_at IS NOT NULL THEN
            RAISE EXCEPTION 'Phiếu đã gửi, chỉ sửa được khi người đánh giá trả lại';
        END IF;
        IF (NEW.confirmed_score, NEW.adjust_reason) IS DISTINCT FROM
            (CASE WHEN TG_OP = 'UPDATE' THEN OLD.confirmed_score END, CASE WHEN TG_OP = 'UPDATE' THEN OLD.adjust_reason END) THEN
            RAISE EXCEPTION 'Công chức không tự xác nhận điểm của mình';
        END IF;
    ELSIF kpi.acts_as_evaluator(NEW.official_id) THEN
        IF TG_OP = 'INSERT' OR NEW.self_score IS DISTINCT FROM OLD.self_score THEN
            RAISE EXCEPTION 'Người đánh giá không sửa điểm tự chấm của công chức';
        END IF;
        IF form.submitted_at IS NULL THEN
            RAISE EXCEPTION 'Công chức chưa gửi phiếu';
        END IF;
    END IF;
    RETURN NEW;
END
$$;

CREATE FUNCTION refuse_frozen(period integer, official integer) RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    RAISE EXCEPTION 'Phiếu % của % đã được xác nhận nên công việc, đề xuất và điểm đ, e của kỳ này không thay đổi được nữa',
        kpi.period_label(period), kpi.name_of(official);
END
$$;

CREATE FUNCTION guard_frozen_form() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF TG_OP <> 'INSERT' AND kpi.form_frozen(OLD.period_id, OLD.official_id) THEN
        PERFORM kpi.refuse_frozen(OLD.period_id, OLD.official_id);
    END IF;
    IF TG_OP <> 'DELETE' AND kpi.form_frozen(NEW.period_id, NEW.official_id) THEN
        PERFORM kpi.refuse_frozen(NEW.period_id, NEW.official_id);
    END IF;
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END
$$;

CREATE FUNCTION guard_frozen_action() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    target record;
BEGIN
    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    IF NEW.assignment_id IS NOT NULL THEN
        SELECT assignments.period_id, assignments.official_id INTO target FROM kpi.assignments WHERE assignments.id = NEW.assignment_id;
    ELSE
        SELECT work_requests.period_id, work_requests.official_id INTO target FROM kpi.work_requests WHERE work_requests.id = NEW.request_id;
    END IF;
    IF kpi.form_frozen(target.period_id, target.official_id) THEN
        PERFORM kpi.refuse_frozen(target.period_id, target.official_id);
    END IF;
    IF NEW.new_official_id IS NOT NULL AND kpi.form_frozen(target.period_id, NEW.new_official_id) THEN
        PERFORM kpi.refuse_frozen(target.period_id, NEW.new_official_id);
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER d_guard_frozen_form BEFORE INSERT OR UPDATE OR DELETE ON assignments
    FOR EACH ROW EXECUTE FUNCTION guard_frozen_form();
ALTER TABLE assignments ENABLE ALWAYS TRIGGER d_guard_frozen_form;
CREATE TRIGGER c_guard_frozen_form BEFORE INSERT OR UPDATE OR DELETE ON work_requests
    FOR EACH ROW EXECUTE FUNCTION guard_frozen_form();
ALTER TABLE work_requests ENABLE ALWAYS TRIGGER c_guard_frozen_form;
CREATE TRIGGER c_guard_frozen_form BEFORE INSERT OR UPDATE OR DELETE ON leader_assessments
    FOR EACH ROW EXECUTE FUNCTION guard_frozen_form();
ALTER TABLE leader_assessments ENABLE ALWAYS TRIGGER c_guard_frozen_form;
CREATE TRIGGER guard_frozen_action BEFORE INSERT OR UPDATE OR DELETE ON work_actions
    FOR EACH ROW EXECUTE FUNCTION guard_frozen_action();
ALTER TABLE work_actions ENABLE ALWAYS TRIGGER guard_frozen_action;
ALTER TABLE monthly_forms ENABLE ALWAYS TRIGGER b_guard_monthly_form;
ALTER TABLE general_scores ENABLE ALWAYS TRIGGER b_guard_general_score;

CREATE FUNCTION form_link(period integer, official integer) RETURNS text
LANGUAGE sql IMMUTABLE
SET search_path = ''
RETURN '/apps/kpi/forms/' || period || '/' || official;

CREATE FUNCTION announce_monthly_form() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    label text := kpi.period_label(NEW.period_id);
    evaluator integer := kpi.evaluator_of(NEW.official_id);
    link text := kpi.form_link(NEW.period_id, NEW.official_id);
    key text := 'form:' || NEW.period_id || ':' || NEW.official_id || ':';
    stamp text := to_char(clock_timestamp(), 'YYYYMMDDHH24MISSUS');
    actor text := coalesce(kpi.name_of(kpi.me()), 'Người đánh giá');
BEGIN
    IF core.uid() IS NULL THEN
        RETURN NULL;
    END IF;
    IF NEW.submitted_at IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.submitted_at IS NULL) THEN
        IF evaluator IS NOT NULL THEN
            PERFORM kpi.send_notice(
                evaluator,
                key || 'sent:' || stamp,
                format('Có phiếu %s chờ xác nhận', label),
                link,
                true,
                format('%s đã gửi phiếu theo dõi, đánh giá %s.', kpi.name_of(NEW.official_id), label)
            );
        END IF;
    ELSIF TG_OP = 'UPDATE' AND OLD.submitted_at IS NOT NULL AND NEW.submitted_at IS NULL THEN
        PERFORM kpi.send_notice(
            NEW.official_id,
            key || 'returned:' || stamp,
            format('Phiếu %s được trả lại để sửa', label),
            link,
            true,
            format('%s trả lại phiếu theo dõi, đánh giá %s để bạn sửa.', actor, label)
        );
    ELSIF NEW.confirmed_at IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.confirmed_at IS NULL) THEN
        PERFORM kpi.send_notice(
            NEW.official_id,
            key || 'confirmed',
            format('Phiếu %s đã được xác nhận', label),
            link,
            false,
            format('%s đã xác nhận phiếu theo dõi, đánh giá %s của bạn.', actor, label)
        );
    END IF;
    PERFORM kpi.publish_change(ARRAY[NEW.official_id, evaluator], jsonb_build_object('form', NEW.period_id || ':' || NEW.official_id));
    RETURN NULL;
END
$$;
CREATE TRIGGER c_announce_monthly_form AFTER INSERT OR UPDATE ON monthly_forms
    FOR EACH ROW EXECUTE FUNCTION announce_monthly_form();
