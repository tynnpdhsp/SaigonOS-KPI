-- SPDX-License-Identifier: Apache-2.0
CREATE FUNCTION user_of(official integer) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN (SELECT officials.user_id FROM kpi.officials WHERE officials.id = user_of.official);

CREATE FUNCTION official_of(sub text) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN (SELECT officials.id FROM kpi.officials WHERE officials.user_id = official_of.sub);

CREATE FUNCTION name_of(official integer) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN (SELECT officials.full_name FROM kpi.officials WHERE officials.id = name_of.official);

CREATE FUNCTION amount(value numeric) RETURNS text
LANGUAGE sql IMMUTABLE
SET search_path = ''
RETURN replace(trim_scale(value)::text, '.', ',');

CREATE FUNCTION day_text(day date) RETURNS text
LANGUAGE sql STABLE
SET search_path = ''
RETURN to_char(day, 'DD/MM/YYYY');

CREATE FUNCTION utc_text(moment timestamptz) RETURNS text
LANGUAGE sql STABLE
SET search_path = ''
RETURN to_char(moment AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');

CREATE FUNCTION send_notice(official integer, dedup_key text, title text, link text, telegram boolean, details text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    person kpi.officials;
    body text := left(details, 2000);
BEGIN
    SELECT * INTO person FROM kpi.officials WHERE officials.id = send_notice.official;
    IF person.user_id IS NOT NULL THEN
        PERFORM core.notify(person.user_id, dedup_key, title, CASE WHEN telegram THEN NULL ELSE body END, link, telegram);
    END IF;
    IF person.email IS NOT NULL THEN
        PERFORM core.send_email(person.email, dedup_key, title, body, link);
    END IF;
END
$$;

CREATE FUNCTION publish_change(officials integer[], data jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    target text;
BEGIN
    FOR target IN
        SELECT DISTINCT person.user_id FROM kpi.officials AS person
        WHERE person.id = ANY (publish_change.officials) AND person.user_id IS NOT NULL
    LOOP
        PERFORM core.publish('user:kpi.' || target, data);
    END LOOP;
END
$$;

CREATE FUNCTION task_link(task bigint) RETURNS text
LANGUAGE sql IMMUTABLE
SET search_path = ''
RETURN '/apps/kpi/tasks/' || task;

CREATE FUNCTION open_task(work kpi.assignments) RETURNS jsonb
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
                format('Việc số %s chưa gửi được', work.id),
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
        format('Việc số %s mới được giao, hạn %s', work.id, kpi.day_text(work.due_on)),
        kpi.task_link(work.id),
        true,
        format(
            '%s giao việc "%s": %s %s, hạn %s.',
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

CREATE FUNCTION begin_flow(variables jsonb) RETURNS jsonb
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
            format('Đề xuất việc phát sinh số %s chờ duyệt', asked.id),
            '/apps/kpi/requests/' || asked.id,
            true,
            format(
                '%s đề xuất việc "%s": %s %s, hạn %s. Lý do: %s',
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

CREATE FUNCTION pending_draft(task bigint, request bigint, kind text, actor integer) RETURNS kpi.work_actions
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    draft kpi.work_actions;
BEGIN
    SELECT * INTO draft FROM kpi.work_actions
    WHERE work_actions.assignment_id IS NOT DISTINCT FROM pending_draft.task
        AND work_actions.request_id IS NOT DISTINCT FROM pending_draft.request
        AND work_actions.kind = pending_draft.kind
        AND work_actions.actor_id = pending_draft.actor
        AND work_actions.committed_at IS NULL
    FOR UPDATE;
    IF draft.id IS NOT NULL THEN
        SET LOCAL kpi.flow = 'on';
        UPDATE kpi.work_actions SET committed_at = now() WHERE work_actions.id = draft.id RETURNING * INTO draft;
        SET LOCAL kpi.flow = '';
    END IF;
    RETURN draft;
END
$$;

CREATE FUNCTION commit_report(variables jsonb) RETURNS jsonb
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
            format('Việc số %s đã nộp, chờ duyệt', work.id),
            kpi.task_link(work.id),
            true,
            format(
                '%s nộp %s %s cho việc "%s".%s',
                kpi.name_of(work.official_id), kpi.amount(draft.completed_quantity), work.output, work.title,
                coalesce(' Ghi chú: ' || draft.note, '')
            )
        );
    ELSE
        PERFORM kpi.send_notice(
            work.reviewer_id,
            'assignment:' || work.id || ':unable:' || draft.id,
            format('Việc số %s cần xử lý', work.id),
            kpi.task_link(work.id),
            true,
            format('%s báo không làm được việc "%s". Lý do: %s', kpi.name_of(work.official_id), work.title, draft.reason)
        );
    END IF;
    PERFORM kpi.publish_change(ARRAY[work.official_id, work.reviewer_id], jsonb_build_object('assignment', work.id));
    RETURN jsonb_build_object('has_draft', true, 'unable', wanted = 'unable');
END
$$;

CREATE FUNCTION commit_review(variables jsonb) RETURNS jsonb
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
            format('Việc số %s đã được duyệt', work.id),
            kpi.task_link(work.id),
            false,
            format('Việc "%s" đã được duyệt.%s', work.title, coalesce(' Nhận xét: ' || draft.reason, ''))
        );
    ELSE
        PERFORM kpi.send_notice(
            work.official_id,
            'assignment:' || work.id || ':rework:' || draft.id,
            format('Việc số %s cần làm lại', work.id),
            kpi.task_link(work.id),
            true,
            format('Việc "%s" cần làm lại. Lý do: %s', work.title, draft.reason)
        );
    END IF;
    PERFORM kpi.publish_change(ARRAY[work.official_id, work.reviewer_id], jsonb_build_object('assignment', work.id));
    RETURN jsonb_build_object('has_draft', true, 'approved', draft.outcome = 'approve');
END
$$;

CREATE FUNCTION commit_handling(variables jsonb) RETURNS jsonb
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
            format('Việc số %s tiếp tục do bạn thực hiện', work.id),
            kpi.task_link(work.id),
            false,
            format('Việc "%s" vẫn do bạn thực hiện. Lý do: %s', work.title, draft.reason)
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
            format('Nhận lại việc số %s vì người được giao trước báo không thực hiện được', work.id)
        ) END,
        work.coefficient, work.share, work.hours, 'extra', work.quantity, work.due_on, actor, work.id, work.needs_file
    )
    RETURNING assignments.id INTO fresh;
    PERFORM kpi.send_notice(
        work.official_id,
        'assignment:' || work.id || ':transferred',
        format('Việc số %s đã chuyển cho người khác', work.id),
        kpi.task_link(work.id),
        false,
        format('Việc "%s" đã chuyển cho %s thực hiện.', work.title, kpi.name_of(draft.new_official_id))
    );
    PERFORM kpi.publish_change(ARRAY[work.official_id, work.reviewer_id], jsonb_build_object('assignment', work.id));
    RETURN jsonb_build_object('has_draft', true, 'transferred', true, 'new_assignment_id', fresh);
END
$$;

CREATE FUNCTION commit_request(variables jsonb) RETURNS jsonb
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
            format('Đề xuất việc phát sinh số %s không được chấp nhận', asked.id),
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

CREATE FUNCTION remind_assignment(variables jsonb) RETURNS jsonb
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
        format('Việc số %s tới hạn ngày %s', work.id, kpi.day_text(work.due_on)),
        kpi.task_link(work.id),
        now() - planned <= interval '1 hour',
        format('Việc "%s" tới hạn ngày %s.', work.title, kpi.day_text(work.due_on))
    );
    RETURN NULL;
END
$$;

CREATE FUNCTION report_overdue(variables jsonb) RETURNS jsonb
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
            format('Việc số %s đã quá hạn ngày %s', work.id, kpi.day_text(work.due_on)),
            kpi.task_link(work.id),
            now() - planned <= interval '1 hour',
            format('Việc "%s" của %s đã quá hạn ngày %s.', work.title, kpi.name_of(work.official_id), kpi.day_text(work.due_on))
        );
    END LOOP;
    RETURN NULL;
END
$$;

GRANT EXECUTE ON FUNCTION begin_flow(jsonb), commit_report(jsonb), commit_review(jsonb), commit_handling(jsonb),
    commit_request(jsonb), remind_assignment(jsonb), report_overdue(jsonb) TO workflow;
