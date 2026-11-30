-- SPDX-License-Identifier: Apache-2.0
CREATE OR REPLACE FUNCTION task_for(task bigint, stage text, reviewer boolean) RETURNS kpi.assignments
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    caller integer := kpi.me();
    work kpi.assignments;
BEGIN
    SELECT * INTO work FROM kpi.assignments WHERE assignments.id = task_for.task FOR UPDATE;
    IF NOT FOUND OR caller IS NULL
        OR (reviewer AND (work.reviewer_id IS DISTINCT FROM caller OR NOT kpi.acts_as_evaluator(work.official_id)))
        OR (NOT reviewer AND work.official_id <> caller) THEN
        RAISE EXCEPTION 'Không có công việc số % trong danh sách công việc %', task, CASE WHEN reviewer THEN 'bạn duyệt' ELSE 'của bạn' END
            USING ERRCODE = 'PT404';
    END IF;
    IF kpi.period_status(work.period_id) <> 'open' THEN
        RAISE EXCEPTION 'Kỳ của công việc số % đã chốt', task;
    END IF;
    IF work.stage <> task_for.stage THEN
        RAISE EXCEPTION 'Công việc số % %', task, kpi.stage_label(work.stage);
    END IF;
    RETURN work;
END
$$;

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
    RETURN jsonb_build_object(
        'valid', true,
        'assignment_id', work.id,
        'assignee', assignee,
        'reviewer', checker,
        'due', kpi.utc_text((work.due_on + 1)::timestamptz - interval '1 second'),
        'remind_at', kpi.utc_text((work.due_on - 1)::timestamptz + interval '8 hours'),
        'overdue_at', kpi.utc_text((work.due_on + 1)::timestamptz + interval '8 hours')
    );
END
$$;

CREATE OR REPLACE FUNCTION begin_flow(variables jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    task bigint := (variables ->> 'assignment_id')::bigint;
    request bigint := (variables ->> 'request_id')::bigint;
    initiator text := variables ->> 'initiator';
    work kpi.assignments;
    asked kpi.work_requests;
    reviewer integer;
BEGIN
    IF (task IS NULL) = (request IS NULL) OR initiator IS NULL THEN
        RETURN jsonb_build_object('valid', false, 'is_request', false);
    END IF;
    IF request IS NOT NULL THEN
        SELECT * INTO asked FROM kpi.work_requests WHERE work_requests.id = request FOR UPDATE;
        reviewer := kpi.evaluator_of(asked.official_id);
        IF asked.id IS NULL OR asked.status <> 'pending' OR asked.opened_at IS NOT NULL
            OR kpi.period_status(asked.period_id) <> 'open'
            OR kpi.user_of(asked.official_id) IS DISTINCT FROM initiator OR kpi.user_of(reviewer) IS NULL THEN
            RETURN jsonb_build_object('valid', false, 'is_request', true);
        END IF;
        SET LOCAL kpi.flow = 'on';
        UPDATE kpi.work_requests SET opened_at = now(), reviewer_id = reviewer
        WHERE work_requests.id = request
        RETURNING * INTO asked;
        SET LOCAL kpi.flow = '';
        PERFORM kpi.send_notice(
            reviewer,
            'request:' || asked.id || ':decide',
            format('Đề xuất công việc phát sinh số %s chờ duyệt', asked.id),
            '/apps/kpi/requests/' || asked.id,
            true,
            format(
                '%s đề xuất công việc "%s": %s %s, hạn %s. Lý do: %s',
                kpi.name_of(asked.official_id), asked.title, kpi.amount(asked.quantity), asked.output,
                kpi.day_text(asked.due_on), asked.reason
            )
        );
        PERFORM kpi.publish_change(ARRAY[asked.official_id, asked.reviewer_id], jsonb_build_object('request', asked.id));
        RETURN jsonb_build_object('valid', true, 'is_request', true, 'reviewer', kpi.user_of(reviewer));
    END IF;
    SELECT * INTO work FROM kpi.assignments WHERE assignments.id = task FOR UPDATE;
    IF work.id IS NULL OR work.stage <> 'draft' OR work.opened_at IS NOT NULL
        OR kpi.period_status(work.period_id) <> 'open' OR kpi.user_of(work.assigned_by) IS DISTINCT FROM initiator THEN
        RETURN jsonb_build_object('valid', false, 'is_request', false);
    END IF;
    RETURN kpi.open_task(work) || jsonb_build_object('is_request', false);
END
$$;

CREATE OR REPLACE FUNCTION commit_report(variables jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    task bigint := (variables ->> 'assignment_id')::bigint;
    wanted text := CASE variables ->> 'outcome' WHEN 'done' THEN 'report' WHEN 'unable' THEN 'unable' END;
    work kpi.assignments;
    draft kpi.work_actions;
BEGIN
    SELECT * INTO work FROM kpi.assignments WHERE assignments.id = task FOR UPDATE;
    IF work.id IS NULL OR work.stage <> 'open' OR wanted IS NULL THEN
        RETURN jsonb_build_object('has_draft', false, 'unable', false);
    END IF;
    draft := kpi.pending_draft(task, NULL, wanted, kpi.official_of(variables ->> 'assignee'));
    IF draft.id IS NULL THEN
        RETURN jsonb_build_object('has_draft', false, 'unable', false);
    END IF;
    SET LOCAL kpi.flow = 'on';
    IF wanted = 'report' THEN
        UPDATE kpi.assignments
        SET stage = 'submitted', completed_quantity = draft.completed_quantity, completed_on = current_date
        WHERE assignments.id = task
        RETURNING * INTO work;
    ELSE
        UPDATE kpi.assignments SET stage = 'unable' WHERE assignments.id = task RETURNING * INTO work;
    END IF;
    SET LOCAL kpi.flow = '';
    IF wanted = 'report' THEN
        PERFORM kpi.send_notice(
            work.reviewer_id,
            'assignment:' || work.id || ':report:' || draft.id,
            format('Công việc số %s đã nộp sản phẩm, chờ duyệt', work.id),
            kpi.task_link(work.id),
            true,
            format(
                '%s nộp %s %s cho công việc "%s".%s',
                kpi.name_of(work.official_id), kpi.amount(draft.completed_quantity), work.output, work.title,
                coalesce(' Ghi chú: ' || draft.note, '')
            )
        );
    ELSE
        PERFORM kpi.send_notice(
            work.reviewer_id,
            'assignment:' || work.id || ':unable:' || draft.id,
            format('Công việc số %s cần xử lý vì người được giao báo không làm được', work.id),
            kpi.task_link(work.id),
            true,
            format('%s báo không làm được công việc "%s". Lý do: %s', kpi.name_of(work.official_id), work.title, draft.reason)
        );
    END IF;
    PERFORM kpi.publish_change(ARRAY[work.official_id, work.reviewer_id], jsonb_build_object('assignment', work.id));
    RETURN jsonb_build_object('has_draft', true, 'unable', wanted = 'unable');
END
$$;

CREATE OR REPLACE FUNCTION commit_review(variables jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    task bigint := (variables ->> 'assignment_id')::bigint;
    actor integer := kpi.official_of(variables ->> 'reviewer');
    work kpi.assignments;
    draft kpi.work_actions;
BEGIN
    SELECT * INTO work FROM kpi.assignments WHERE assignments.id = task FOR UPDATE;
    IF work.id IS NULL OR work.stage <> 'submitted' THEN
        RETURN jsonb_build_object('has_draft', false, 'approved', false);
    END IF;
    draft := kpi.pending_draft(task, NULL, 'review', actor);
    IF draft.id IS NULL THEN
        RETURN jsonb_build_object('has_draft', false, 'approved', false);
    END IF;
    SET LOCAL kpi.flow = 'on';
    UPDATE kpi.assignments
    SET stage = CASE WHEN draft.outcome = 'approve' THEN 'approved' ELSE 'open' END,
        approved_at = CASE WHEN draft.outcome = 'approve' THEN now() END,
        approved_by = CASE WHEN draft.outcome = 'approve' THEN actor END,
        rework_count = assignments.rework_count + CASE WHEN draft.outcome = 'rework' THEN 1 ELSE 0 END,
        delay_excuse = coalesce(draft.delay_excuse, assignments.delay_excuse),
        delay_excused_by = CASE WHEN draft.delay_excuse IS NOT NULL THEN actor ELSE assignments.delay_excused_by END,
        quality_excuse = coalesce(draft.quality_excuse, assignments.quality_excuse),
        quality_excused_by = CASE WHEN draft.quality_excuse IS NOT NULL THEN actor ELSE assignments.quality_excused_by END
    WHERE assignments.id = task
    RETURNING * INTO work;
    SET LOCAL kpi.flow = '';
    IF draft.outcome = 'approve' THEN
        PERFORM kpi.send_notice(
            work.official_id,
            'assignment:' || work.id || ':approved',
            format('Công việc số %s đã được duyệt', work.id),
            kpi.task_link(work.id),
            false,
            format('Công việc "%s" đã được duyệt.%s', work.title, coalesce(' Nhận xét: ' || draft.reason, ''))
        );
    ELSE
        PERFORM kpi.send_notice(
            work.official_id,
            'assignment:' || work.id || ':rework:' || draft.id,
            format('Công việc số %s cần làm lại', work.id),
            kpi.task_link(work.id),
            true,
            format('Công việc "%s" cần làm lại. Lý do: %s', work.title, draft.reason)
        );
    END IF;
    PERFORM kpi.publish_change(ARRAY[work.official_id, work.reviewer_id], jsonb_build_object('assignment', work.id));
    RETURN jsonb_build_object('has_draft', true, 'approved', draft.outcome = 'approve');
END
$$;

CREATE OR REPLACE FUNCTION commit_handling(variables jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    task bigint := (variables ->> 'assignment_id')::bigint;
    actor integer := kpi.official_of(variables ->> 'reviewer');
    work kpi.assignments;
    draft kpi.work_actions;
    fresh bigint;
BEGIN
    SELECT * INTO work FROM kpi.assignments WHERE assignments.id = task FOR UPDATE;
    IF work.id IS NULL OR work.stage <> 'unable' THEN
        RETURN jsonb_build_object('has_draft', false, 'transferred', false);
    END IF;
    draft := kpi.pending_draft(task, NULL, 'handle', actor);
    IF draft.id IS NULL THEN
        RETURN jsonb_build_object('has_draft', false, 'transferred', false);
    END IF;
    SET LOCAL kpi.flow = 'on';
    IF draft.outcome = 'keep' THEN
        UPDATE kpi.assignments SET stage = 'open' WHERE assignments.id = task;
        SET LOCAL kpi.flow = '';
        PERFORM kpi.send_notice(
            work.official_id,
            'assignment:' || work.id || ':keep:' || draft.id,
            format('Công việc số %s tiếp tục do bạn thực hiện', work.id),
            kpi.task_link(work.id),
            false,
            format('Công việc "%s" vẫn do bạn thực hiện. Lý do: %s', work.title, draft.reason)
        );
        PERFORM kpi.publish_change(ARRAY[work.official_id, work.reviewer_id], jsonb_build_object('assignment', work.id));
        RETURN jsonb_build_object('has_draft', true, 'transferred', false);
    END IF;
    UPDATE kpi.assignments SET stage = 'transferred', transferred = true WHERE assignments.id = task;
    SET LOCAL kpi.flow = '';
    INSERT INTO kpi.assignments (
        period_id, official_id, basis, product_id, title, output, outside_reason, coefficient, share, hours, kind, quantity,
        due_on, assigned_by, transferred_from, needs_file
    )
    VALUES (
        work.period_id, draft.new_official_id, work.basis, work.product_id, work.title, work.output,
        CASE WHEN work.basis = 'outside' THEN coalesce(
            work.outside_reason,
            format('Nhận lại công việc số %s vì người được giao trước báo không thực hiện được', work.id)
        ) END,
        work.coefficient, work.share, work.hours, 'extra', work.quantity, work.due_on, actor, work.id, work.needs_file
    )
    RETURNING assignments.id INTO fresh;
    PERFORM kpi.send_notice(
        work.official_id,
        'assignment:' || work.id || ':transferred',
        format('Công việc số %s đã chuyển cho người khác', work.id),
        kpi.task_link(work.id),
        false,
        format('Công việc "%s" đã chuyển cho %s thực hiện.', work.title, kpi.name_of(draft.new_official_id))
    );
    PERFORM kpi.publish_change(ARRAY[work.official_id, work.reviewer_id], jsonb_build_object('assignment', work.id));
    RETURN jsonb_build_object('has_draft', true, 'transferred', true, 'new_assignment_id', fresh);
END
$$;

CREATE OR REPLACE FUNCTION commit_request(variables jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    request bigint := (variables ->> 'request_id')::bigint;
    actor integer := kpi.official_of(variables ->> 'reviewer');
    asked kpi.work_requests;
    draft kpi.work_actions;
    work kpi.assignments;
    opened jsonb;
BEGIN
    SELECT * INTO asked FROM kpi.work_requests WHERE work_requests.id = request FOR UPDATE;
    IF asked.id IS NULL OR asked.status <> 'pending' OR asked.opened_at IS NULL THEN
        RETURN jsonb_build_object('has_draft', false, 'accepted', false);
    END IF;
    draft := kpi.pending_draft(NULL, request, 'decide', actor);
    IF draft.id IS NULL THEN
        RETURN jsonb_build_object('has_draft', false, 'accepted', false);
    END IF;
    IF draft.outcome = 'reject' THEN
        SET LOCAL kpi.flow = 'on';
        UPDATE kpi.work_requests SET status = 'rejected', decided_at = now() WHERE work_requests.id = request;
        SET LOCAL kpi.flow = '';
        PERFORM kpi.send_notice(
            asked.official_id,
            'request:' || asked.id || ':rejected',
            format('Đề xuất công việc phát sinh số %s không được chấp nhận', asked.id),
            '/apps/kpi/requests/' || asked.id,
            false,
            format('Đề xuất "%s" không được chấp nhận. Lý do: %s', asked.title, draft.reason)
        );
        PERFORM kpi.publish_change(ARRAY[asked.official_id, asked.reviewer_id], jsonb_build_object('request', asked.id));
        RETURN jsonb_build_object('has_draft', true, 'accepted', false);
    END IF;
    INSERT INTO kpi.assignments (
        period_id, official_id, basis, product_id, title, output, outside_reason, coefficient, kind, quantity, due_on, assigned_by
    )
    VALUES (
        asked.period_id, asked.official_id, CASE WHEN asked.product_id IS NULL THEN 'outside' ELSE 'catalog' END,
        asked.product_id, asked.title, asked.output, CASE WHEN asked.product_id IS NULL THEN asked.reason END,
        asked.coefficient, 'adhoc', asked.quantity, asked.due_on, actor
    )
    RETURNING * INTO work;
    SET LOCAL kpi.flow = 'on';
    UPDATE kpi.work_requests SET status = 'accepted', assignment_id = work.id, decided_at = now()
    WHERE work_requests.id = request;
    SET LOCAL kpi.flow = '';
    opened := kpi.open_task(work);
    PERFORM kpi.publish_change(ARRAY[asked.official_id, asked.reviewer_id], jsonb_build_object('request', asked.id));
    RETURN opened || jsonb_build_object('has_draft', true, 'accepted', (opened ->> 'valid')::boolean);
END
$$;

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
        now() - planned <= interval '1 hour',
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
            now() - planned <= interval '1 hour',
            format('Công việc "%s" của %s đã quá hạn ngày %s.', work.title, kpi.name_of(work.official_id), kpi.day_text(work.due_on))
        );
    END LOOP;
    RETURN NULL;
END
$$;
