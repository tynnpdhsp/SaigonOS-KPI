-- SPDX-License-Identifier: Apache-2.0
CREATE OR REPLACE FUNCTION prepare_work_request() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    period kpi.periods;
    person kpi.officials;
    product record;
BEGIN
    IF TG_OP = 'DELETE' THEN
        IF OLD.opened_at IS NOT NULL AND NOT kpi.by_flow() THEN
            RAISE EXCEPTION 'Đề xuất đã gửi nên không xóa được';
        END IF;
        RETURN OLD;
    END IF;
    IF NOT kpi.by_flow() AND (NEW.status, NEW.reviewer_id, NEW.assignment_id, NEW.opened_at, NEW.decided_at) IS DISTINCT FROM (
        CASE WHEN TG_OP = 'UPDATE' THEN OLD.status ELSE 'pending' END,
        CASE WHEN TG_OP = 'UPDATE' THEN OLD.reviewer_id END,
        CASE WHEN TG_OP = 'UPDATE' THEN OLD.assignment_id END,
        CASE WHEN TG_OP = 'UPDATE' THEN OLD.opened_at END,
        CASE WHEN TG_OP = 'UPDATE' THEN OLD.decided_at END
    ) THEN
        RAISE EXCEPTION 'Kết quả duyệt đề xuất chỉ được ghi qua quy trình giao việc' USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF TG_OP = 'UPDATE' THEN
        IF (NEW.period_id, NEW.official_id, NEW.product_id, NEW.title, NEW.output, NEW.coefficient, NEW.quantity, NEW.due_on,
            NEW.reason, NEW.created_at)
            IS DISTINCT FROM (OLD.period_id, OLD.official_id, OLD.product_id, OLD.title, OLD.output, OLD.coefficient,
            OLD.quantity, OLD.due_on, OLD.reason, OLD.created_at) THEN
            RAISE EXCEPTION 'Không sửa được nội dung của đề xuất';
        END IF;
        RETURN NEW;
    END IF;
    SELECT * INTO period FROM kpi.periods WHERE periods.id = NEW.period_id;
    SELECT * INTO person FROM kpi.officials WHERE officials.id = NEW.official_id;
    IF NEW.due_on NOT BETWEEN period.due_from AND period.due_to THEN
        RAISE EXCEPTION 'Hạn % nằm ngoài kỳ, kỳ này tính các việc có hạn từ % đến %', NEW.due_on, period.due_from, period.due_to;
    END IF;
    IF person.started_on > period.due_to OR person.ended_on < period.due_from THEN
        RAISE EXCEPTION 'Công chức không công tác trong kỳ này';
    END IF;
    IF kpi.evaluator_of(NEW.official_id) IS NULL THEN
        RAISE EXCEPTION 'Người đứng đầu cơ quan do cấp trên đánh giá nên không đăng ký việc phát sinh ở đây';
    END IF;
    IF NEW.product_id IS NOT NULL THEN
        SELECT catalog_products.output, catalogs.status INTO product
        FROM kpi.catalog_products JOIN kpi.catalogs ON catalogs.id = catalog_products.catalog_id
        WHERE catalog_products.id = NEW.product_id;
        IF product.status IS DISTINCT FROM 'approved' THEN
            RAISE EXCEPTION 'Chỉ chọn sản phẩm trong danh mục đã phê duyệt';
        END IF;
        NEW.output := coalesce(NEW.output, product.output);
    END IF;
    IF NOT kpi.long_enough(NEW.reason) THEN
        RAISE EXCEPTION 'Đăng ký việc phát sinh phải ghi lý do dài ít nhất % ký tự', (kpi.current_config()).min_reason_length;
    END IF;
    IF NOT kpi.by_flow() THEN
        NEW.created_at := now();
    END IF;
    RETURN NEW;
END
$$;

CREATE FUNCTION timer_variables(due date) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN jsonb_build_object(
    'due', kpi.utc_text((due + 1)::timestamptz - interval '1 second'),
    'remind_at', kpi.utc_text((due - 1)::timestamptz + interval '8 hours'),
    'overdue_at', kpi.utc_text((due + 1)::timestamptz + interval '8 hours')
);

CREATE OR REPLACE FUNCTION open_task(work kpi.assignments) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    reviewer integer := coalesce(kpi.evaluator_of(work.official_id), work.assigned_by);
    assignee text := kpi.user_of(work.official_id);
    checker text := kpi.user_of(reviewer);
BEGIN
    IF assignee IS NULL OR checker IS NULL THEN
        IF kpi.user_of(work.assigned_by) IS NOT NULL THEN
            PERFORM core.notify(
                kpi.user_of(work.assigned_by),
                'assignment:' || work.id || ':no-account',
                format('Công việc số %s chưa gửi được', work.id),
                'Người được giao hoặc người duyệt chưa có tài khoản đăng nhập.',
                kpi.task_link(work.id)
            );
        END IF;
        RETURN jsonb_build_object('valid', false);
    END IF;
    SET LOCAL kpi.flow = 'on';
    UPDATE kpi.assignments SET opened_at = now(), stage = 'open', reviewer_id = reviewer
    WHERE assignments.id = work.id
    RETURNING * INTO work;
    SET LOCAL kpi.flow = '';
    PERFORM kpi.send_notice(
        work.official_id,
        'assignment:' || work.id || ':open',
        format('Công việc số %s mới được giao, hạn %s', work.id, kpi.day_text(work.due_on)),
        kpi.task_link(work.id),
        true,
        format(
            '%s giao công việc "%s": %s %s, hạn %s.',
            coalesce(kpi.name_of(work.assigned_by), 'Người đánh giá'), work.title, kpi.amount(work.quantity), work.output,
            kpi.day_text(work.due_on)
        )
    );
    PERFORM kpi.publish_change(ARRAY[work.official_id, work.reviewer_id], jsonb_build_object('assignment', work.id));
    RETURN jsonb_build_object('valid', true, 'assignment_id', work.id, 'assignee', assignee, 'reviewer', checker)
        || kpi.timer_variables(work.due_on);
END
$$;

CREATE FUNCTION telegram_in_time(planned timestamptz, variables jsonb) RETURNS boolean
LANGUAGE sql STABLE
SET search_path = ''
RETURN now() - planned <= interval '1 hour'
    AND planned >= coalesce((variables ->> 'started_at')::timestamptz, '-infinity'::timestamptz);

CREATE OR REPLACE FUNCTION remind_assignment(variables jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    work kpi.assignments;
    planned timestamptz := (variables ->> 'remind_at')::timestamptz;
BEGIN
    SELECT * INTO work FROM kpi.assignments WHERE assignments.id = (variables ->> 'assignment_id')::bigint;
    IF work.id IS NULL OR work.stage <> 'open' OR work.opened_at >= planned THEN
        RETURN NULL;
    END IF;
    PERFORM kpi.send_notice(
        work.official_id,
        'assignment:' || work.id || ':remind',
        format('Công việc số %s sắp tới hạn ngày %s', work.id, kpi.day_text(work.due_on)),
        kpi.task_link(work.id),
        kpi.telegram_in_time(planned, variables),
        format('Công việc "%s" sắp tới hạn ngày %s.', work.title, kpi.day_text(work.due_on))
    );
    RETURN NULL;
END
$$;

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
    RETURN NULL;
END
$$;
