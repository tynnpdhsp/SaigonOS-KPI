-- SPDX-License-Identifier: Apache-2.0
CREATE OR REPLACE FUNCTION guard_general_score() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    caller integer := kpi.me();
    own boolean := caller IS NOT NULL AND caller = NEW.official_id;
    form kpi.monthly_forms;
    limit_points numeric := (SELECT general_criteria.max_points FROM kpi.general_criteria WHERE general_criteria.code = NEW.criterion);
BEGIN
    IF own THEN
        IF (NEW.confirmed_score, NEW.adjust_reason) IS DISTINCT FROM
            (CASE WHEN TG_OP = 'UPDATE' THEN OLD.confirmed_score END, CASE WHEN TG_OP = 'UPDATE' THEN OLD.adjust_reason END) THEN
            RAISE EXCEPTION 'Công chức không tự xác nhận điểm của mình';
        END IF;
        IF TG_OP = 'UPDATE' AND NEW.self_score IS DISTINCT FROM OLD.self_score THEN
            NEW.confirmed_score := NULL;
            NEW.adjust_reason := NULL;
        END IF;
    END IF;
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
    IF own THEN
        IF form.submitted_at IS NOT NULL THEN
            RAISE EXCEPTION 'Phiếu đã gửi, chỉ sửa được khi người đánh giá trả lại';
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
