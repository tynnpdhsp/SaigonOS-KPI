-- SPDX-License-Identifier: Apache-2.0
CREATE TABLE monthly_forms (
    period_id integer NOT NULL REFERENCES periods (id),
    official_id integer NOT NULL REFERENCES officials (id),
    strengths text CHECK (length(strengths) <= 4000),
    weaknesses text CHECK (length(weaknesses) <= 4000),
    submitted_at timestamptz,
    reviewer_comment text CHECK (length(reviewer_comment) <= 4000),
    confirmed_by integer REFERENCES officials (id),
    confirmed_at timestamptz,
    PRIMARY KEY (period_id, official_id),
    CHECK ((confirmed_at IS NULL) = (confirmed_by IS NULL)),
    CHECK (confirmed_at IS NULL OR submitted_at IS NOT NULL)
);

CREATE TABLE general_scores (
    period_id integer NOT NULL,
    official_id integer NOT NULL,
    criterion text NOT NULL REFERENCES general_criteria (code),
    self_score numeric(3, 1) NOT NULL CHECK (self_score >= 0),
    confirmed_score numeric(3, 1) CHECK (confirmed_score >= 0),
    adjust_reason text CHECK (length(adjust_reason) <= 1000),
    PRIMARY KEY (period_id, official_id, criterion),
    FOREIGN KEY (period_id, official_id) REFERENCES monthly_forms (period_id, official_id) ON DELETE CASCADE
);

CREATE TABLE leader_assessments (
    period_id integer NOT NULL REFERENCES periods (id),
    official_id integer NOT NULL REFERENCES officials (id),
    organizing text NOT NULL CHECK (organizing IN ('full', 'reduced')),
    organizing_reason text CHECK (length(organizing_reason) <= 1000),
    unity text NOT NULL CHECK (unity IN ('full', 'reduced')),
    unity_reason text CHECK (length(unity_reason) <= 1000),
    assessed_by integer REFERENCES officials (id),
    assessed_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (period_id, official_id)
);

CREATE TABLE absences (
    official_id integer NOT NULL REFERENCES officials (id),
    year integer NOT NULL CHECK (year BETWEEN 2000 AND 2100),
    month smallint NOT NULL CHECK (month BETWEEN 1 AND 12),
    reason text NOT NULL CHECK (reason IN ('sick', 'maternity', 'unpaid', 'other')),
    note text CHECK (length(note) <= 1000),
    PRIMARY KEY (official_id, year, month)
);

CREATE TABLE rating_conditions (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    official_id integer NOT NULL REFERENCES officials (id),
    year integer NOT NULL CHECK (year BETWEEN 2000 AND 2100),
    kind text NOT NULL CHECK (kind IN ('degradation', 'discipline', 'corruption')),
    decided_on date NOT NULL,
    note text NOT NULL CHECK (note = btrim(note) AND length(note) BETWEEN 1 AND 1000)
);
CREATE INDEX rating_conditions_official ON rating_conditions (official_id, year);

CREATE TABLE org_ratings (
    unit_id integer NOT NULL REFERENCES units (id),
    year integer NOT NULL CHECK (year BETWEEN 2000 AND 2100),
    level text NOT NULL CHECK (level IN ('excellent', 'good', 'pass', 'fail')),
    outstanding boolean NOT NULL DEFAULT false,
    note text CHECK (length(note) <= 1000),
    PRIMARY KEY (unit_id, year)
);

CREATE FUNCTION long_enough(reason text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN length(btrim(coalesce(reason, ''))) >= (kpi.current_config()).min_reason_length;

CREATE FUNCTION guard_monthly_form() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    caller integer := kpi.me();
BEGIN
    IF TG_OP = 'UPDATE' AND OLD.confirmed_at IS NOT NULL THEN
        RAISE EXCEPTION 'Phiếu đã được xác nhận nên không sửa được';
    END IF;
    IF caller IS NULL THEN
        RETURN NEW;
    END IF;
    IF caller = NEW.official_id THEN
        IF TG_OP = 'UPDATE' AND OLD.submitted_at IS NOT NULL THEN
            RAISE EXCEPTION 'Phiếu đã nộp, chỉ sửa được khi người đánh giá trả lại';
        END IF;
        IF (NEW.reviewer_comment, NEW.confirmed_by, NEW.confirmed_at) IS DISTINCT FROM
            (CASE WHEN TG_OP = 'UPDATE' THEN OLD.reviewer_comment END, NULL::integer, NULL::timestamptz) THEN
            RAISE EXCEPTION 'Công chức không tự nhận xét hay xác nhận phiếu của mình';
        END IF;
    ELSIF kpi.acts_as_evaluator(NEW.official_id) THEN
        IF TG_OP = 'INSERT' OR (NEW.strengths, NEW.weaknesses) IS DISTINCT FROM (OLD.strengths, OLD.weaknesses)
            OR (NEW.submitted_at IS DISTINCT FROM OLD.submitted_at AND NEW.submitted_at IS NOT NULL) THEN
            RAISE EXCEPTION 'Người đánh giá không lập hay sửa phần tự đánh giá của công chức';
        END IF;
        IF OLD.submitted_at IS NULL THEN
            RAISE EXCEPTION 'Công chức chưa nộp phiếu';
        END IF;
        IF NEW.submitted_at IS NULL AND NEW.confirmed_at IS NOT NULL THEN
            RAISE EXCEPTION 'Không vừa trả lại vừa xác nhận phiếu';
        END IF;
        IF NEW.confirmed_at IS NOT NULL THEN
            NEW.confirmed_by := caller;
        END IF;
    END IF;
    RETURN NEW;
END
$$;

CREATE FUNCTION guard_general_score() RETURNS trigger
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
            RAISE EXCEPTION 'Phiếu đã nộp, chỉ sửa được khi người đánh giá trả lại';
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
            RAISE EXCEPTION 'Công chức chưa nộp phiếu';
        END IF;
    END IF;
    RETURN NEW;
END
$$;

CREATE FUNCTION guard_leader_assessment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF (SELECT officials.role FROM kpi.officials WHERE officials.id = NEW.official_id) = 'staff' THEN
        RAISE EXCEPTION 'Chỉ chấm điểm đ, e cho người đứng đầu và cấp phó';
    END IF;
    IF (NEW.organizing = 'reduced' AND NOT kpi.long_enough(NEW.organizing_reason))
        OR (NEW.unity = 'reduced' AND NOT kpi.long_enough(NEW.unity_reason)) THEN
        RAISE EXCEPTION 'Chấm 50%% phải ghi lý do dài ít nhất % ký tự', (kpi.current_config()).min_reason_length;
    END IF;
    NEW.assessed_by := coalesce(kpi.me(), NEW.assessed_by);
    NEW.assessed_at := now();
    RETURN NEW;
END
$$;

CREATE FUNCTION guard_rating_condition() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NEW.kind = 'corruption' AND (SELECT officials.role FROM kpi.officials WHERE officials.id = NEW.official_id) = 'staff' THEN
        RAISE EXCEPTION 'Căn cứ tham ô, tham nhũng, lãng phí ở đơn vị phụ trách chỉ áp dụng cho công chức lãnh đạo, quản lý';
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER a_guard_closed_period BEFORE INSERT OR UPDATE OR DELETE ON monthly_forms
    FOR EACH ROW EXECUTE FUNCTION guard_closed_period();
CREATE TRIGGER a_guard_closed_period BEFORE INSERT OR UPDATE OR DELETE ON general_scores
    FOR EACH ROW EXECUTE FUNCTION guard_closed_period();
CREATE TRIGGER a_guard_closed_period BEFORE INSERT OR UPDATE OR DELETE ON leader_assessments
    FOR EACH ROW EXECUTE FUNCTION guard_closed_period();
ALTER TABLE monthly_forms ENABLE ALWAYS TRIGGER a_guard_closed_period;
ALTER TABLE general_scores ENABLE ALWAYS TRIGGER a_guard_closed_period;
ALTER TABLE leader_assessments ENABLE ALWAYS TRIGGER a_guard_closed_period;
CREATE TRIGGER b_guard_monthly_form BEFORE INSERT OR UPDATE ON monthly_forms
    FOR EACH ROW EXECUTE FUNCTION guard_monthly_form();
CREATE TRIGGER b_guard_general_score BEFORE INSERT OR UPDATE ON general_scores
    FOR EACH ROW EXECUTE FUNCTION guard_general_score();
CREATE TRIGGER b_guard_leader_assessment BEFORE INSERT OR UPDATE ON leader_assessments
    FOR EACH ROW EXECUTE FUNCTION guard_leader_assessment();
CREATE TRIGGER guard_rating_condition BEFORE INSERT OR UPDATE ON rating_conditions
    FOR EACH ROW EXECUTE FUNCTION guard_rating_condition();

ALTER TABLE monthly_forms ENABLE ROW LEVEL SECURITY;
ALTER TABLE general_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE leader_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE absences ENABLE ROW LEVEL SECURITY;
ALTER TABLE rating_conditions ENABLE ROW LEVEL SECURITY;
ALTER TABLE org_ratings ENABLE ROW LEVEL SECURITY;

CREATE POLICY viewer_reads ON monthly_forms FOR SELECT USING (official_id = ANY ((SELECT kpi.visible_officials())::integer[]));
CREATE POLICY self_creates ON monthly_forms FOR INSERT WITH CHECK (official_id = kpi.me());
CREATE POLICY self_or_evaluator_updates ON monthly_forms FOR UPDATE
    USING (official_id = kpi.me() OR kpi.acts_as_evaluator(official_id))
    WITH CHECK (official_id = kpi.me() OR kpi.acts_as_evaluator(official_id));

CREATE POLICY viewer_reads ON general_scores FOR SELECT USING (official_id = ANY ((SELECT kpi.visible_officials())::integer[]));
CREATE POLICY self_creates ON general_scores FOR INSERT WITH CHECK (official_id = kpi.me());
CREATE POLICY self_or_evaluator_updates ON general_scores FOR UPDATE
    USING (official_id = kpi.me() OR kpi.acts_as_evaluator(official_id))
    WITH CHECK (official_id = kpi.me() OR kpi.acts_as_evaluator(official_id));

CREATE POLICY viewer_reads ON leader_assessments FOR SELECT USING (official_id = ANY ((SELECT kpi.visible_officials())::integer[]));
CREATE POLICY evaluator_writes ON leader_assessments FOR INSERT WITH CHECK (kpi.acts_as_evaluator(official_id));
CREATE POLICY evaluator_updates ON leader_assessments FOR UPDATE
    USING (kpi.acts_as_evaluator(official_id)) WITH CHECK (kpi.acts_as_evaluator(official_id));

CREATE POLICY viewer_reads ON absences FOR SELECT USING (official_id = ANY ((SELECT kpi.visible_officials())::integer[]));
CREATE POLICY personnel_writes ON absences FOR ALL
    USING (core.has_role('kpi.to-chuc-can-bo')) WITH CHECK (core.has_role('kpi.to-chuc-can-bo'));

CREATE POLICY viewer_reads ON rating_conditions FOR SELECT USING (official_id = ANY ((SELECT kpi.visible_officials())::integer[]));
CREATE POLICY personnel_writes ON rating_conditions FOR ALL
    USING (core.has_role('kpi.to-chuc-can-bo')) WITH CHECK (core.has_role('kpi.to-chuc-can-bo'));

CREATE POLICY everyone_reads ON org_ratings FOR SELECT USING (true);
CREATE POLICY personnel_writes ON org_ratings FOR ALL
    USING (core.has_role('kpi.to-chuc-can-bo')) WITH CHECK (core.has_role('kpi.to-chuc-can-bo'));

CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON monthly_forms FOR EACH ROW EXECUTE FUNCTION core.audit();
CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON general_scores FOR EACH ROW EXECUTE FUNCTION core.audit();
CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON leader_assessments FOR EACH ROW EXECUTE FUNCTION core.audit();
CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON absences FOR EACH ROW EXECUTE FUNCTION core.audit();
CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON rating_conditions FOR EACH ROW EXECUTE FUNCTION core.audit();
CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON org_ratings FOR EACH ROW EXECUTE FUNCTION core.audit();

GRANT SELECT, INSERT, UPDATE ON monthly_forms, general_scores, leader_assessments TO kpi_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON absences, rating_conditions, org_ratings TO kpi_user;
GRANT USAGE ON SEQUENCE rating_conditions_id_seq TO kpi_user;
