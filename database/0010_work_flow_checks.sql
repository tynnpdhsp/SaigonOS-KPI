-- SPDX-License-Identifier: Apache-2.0
CREATE FUNCTION stage_label(stage text) RETURNS text
LANGUAGE sql IMMUTABLE
SET search_path = ''
RETURN CASE stage
    WHEN 'draft' THEN 'chưa được gửi cho công chức'
    WHEN 'open' THEN 'đang được thực hiện'
    WHEN 'submitted' THEN 'đang chờ duyệt'
    WHEN 'unable' THEN 'đang chờ xử lý vì người được giao báo không làm được'
    WHEN 'approved' THEN 'đã được duyệt'
    WHEN 'transferred' THEN 'đã chuyển cho người khác'
END;

CREATE FUNCTION require_reason(reason text, action text) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NOT kpi.long_enough(reason) THEN
        RAISE EXCEPTION '% phải ghi lý do dài ít nhất % ký tự', action, (kpi.current_config()).min_reason_length;
    END IF;
    RETURN btrim(reason);
END
$$;

CREATE FUNCTION optional_reason(reason text, action text) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF nullif(btrim(reason), '') IS NULL THEN
        RETURN NULL;
    END IF;
    RETURN kpi.require_reason(reason, action);
END
$$;

CREATE FUNCTION task_for(task bigint, stage text, reviewer boolean) RETURNS kpi.assignments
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
        RAISE EXCEPTION 'Không có việc số % trong danh sách việc %', task, CASE WHEN reviewer THEN 'bạn duyệt' ELSE 'của bạn' END
            USING ERRCODE = 'no_data_found';
    END IF;
    IF kpi.period_status(work.period_id) <> 'open' THEN
        RAISE EXCEPTION 'Kỳ của việc số % đã chốt', task;
    END IF;
    IF work.stage <> task_for.stage THEN
        RAISE EXCEPTION 'Việc số % %', task, kpi.stage_label(work.stage);
    END IF;
    RETURN work;
END
$$;

CREATE FUNCTION save_draft(draft kpi.work_actions) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    saved bigint;
BEGIN
    UPDATE kpi.work_actions
    SET actor_id = draft.actor_id,
        completed_quantity = draft.completed_quantity,
        note = draft.note,
        files = coalesce(draft.files, '{}'),
        outcome = draft.outcome,
        reason = draft.reason,
        delay_excuse = draft.delay_excuse,
        quality_excuse = draft.quality_excuse,
        new_official_id = draft.new_official_id,
        saved_at = now()
    WHERE work_actions.assignment_id IS NOT DISTINCT FROM draft.assignment_id
        AND work_actions.request_id IS NOT DISTINCT FROM draft.request_id
        AND work_actions.kind = draft.kind
        AND work_actions.committed_at IS NULL
    RETURNING work_actions.id INTO saved;
    IF NOT FOUND THEN
        INSERT INTO kpi.work_actions (
            assignment_id, request_id, official_id, kind, actor_id, completed_quantity, note, files, outcome, reason,
            delay_excuse, quality_excuse, new_official_id
        )
        VALUES (
            draft.assignment_id, draft.request_id, draft.official_id, draft.kind, draft.actor_id, draft.completed_quantity,
            draft.note, coalesce(draft.files, '{}'), draft.outcome, draft.reason, draft.delay_excuse, draft.quality_excuse, draft.new_official_id
        )
        RETURNING work_actions.id INTO saved;
    END IF;
    RETURN saved;
END
$$;

CREATE FUNCTION report_assignment(task bigint, done numeric, file_ids uuid[] DEFAULT '{}', comment text DEFAULT NULL)
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    work kpi.assignments := kpi.task_for(task, 'open', false);
    wanted uuid[] := ARRAY(SELECT DISTINCT picked FROM unnest(coalesce(file_ids, '{}')) AS picked WHERE picked IS NOT NULL);
    stored record;
    seen integer := 0;
    draft kpi.work_actions;
BEGIN
    IF done IS NULL OR done <= 0 OR done > work.quantity THEN
        RAISE EXCEPTION 'Số lượng hoàn thành phải lớn hơn 0 và không vượt số lượng giao %', work.quantity;
    END IF;
    IF cardinality(wanted) > 20 THEN
        RAISE EXCEPTION 'Mỗi lần báo xong kèm tối đa 20 file';
    END IF;
    IF work.needs_file AND cardinality(wanted) = 0 THEN
        RAISE EXCEPTION 'Báo xong phải kèm ít nhất một file sản phẩm';
    END IF;
    FOR stored IN SELECT files.name, files.owner, files.status FROM core.files WHERE files.id = ANY (wanted) LOOP
        seen := seen + 1;
        IF stored.owner IS DISTINCT FROM core.uid() THEN
            RAISE EXCEPTION 'File % không do bạn tải lên nên không nộp được', stored.name;
        ELSIF stored.status = 'infected' THEN
            RAISE EXCEPTION 'File % có mã độc nên không nộp được', stored.name;
        ELSIF stored.status <> 'clean' THEN
            RAISE EXCEPTION 'File % chưa quét mã độc xong', stored.name;
        END IF;
    END LOOP;
    IF seen <> cardinality(wanted) THEN
        RAISE EXCEPTION 'Không tìm thấy file sản phẩm đã chọn';
    END IF;
    draft.assignment_id := work.id;
    draft.official_id := work.official_id;
    draft.kind := 'report';
    draft.actor_id := work.official_id;
    draft.completed_quantity := done;
    draft.files := wanted;
    draft.note := nullif(btrim(comment), '');
    RETURN kpi.save_draft(draft);
END
$$;

CREATE FUNCTION report_unable(task bigint, reason text) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    work kpi.assignments := kpi.task_for(task, 'open', false);
    draft kpi.work_actions;
BEGIN
    draft.assignment_id := work.id;
    draft.official_id := work.official_id;
    draft.kind := 'unable';
    draft.actor_id := work.official_id;
    draft.reason := kpi.require_reason(report_unable.reason, 'Báo không làm được');
    RETURN kpi.save_draft(draft);
END
$$;

CREATE FUNCTION review_assignment(
    task bigint,
    outcome text,
    reason text DEFAULT NULL,
    delay_excuse text DEFAULT NULL,
    quality_excuse text DEFAULT NULL
) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    work kpi.assignments := kpi.task_for(task, 'submitted', true);
    submitted uuid[];
    seen integer;
    draft kpi.work_actions;
BEGIN
    IF review_assignment.outcome IS NULL OR review_assignment.outcome NOT IN ('approve', 'rework') THEN
        RAISE EXCEPTION 'Kết quả duyệt phải là đạt hoặc yêu cầu làm lại';
    END IF;
    SELECT work_actions.files INTO submitted
    FROM kpi.work_actions
    WHERE work_actions.assignment_id = work.id AND work_actions.kind = 'report' AND work_actions.committed_at IS NOT NULL
    ORDER BY work_actions.committed_at DESC, work_actions.id DESC
    LIMIT 1;
    SELECT count(*) INTO seen FROM core.files WHERE files.id = ANY (submitted);
    IF seen < cardinality(submitted) THEN
        RAISE EXCEPTION 'Bạn chưa mở được file sản phẩm của lần nộp này. Công chức cần chia sẻ file cho bạn';
    END IF;
    draft.assignment_id := work.id;
    draft.official_id := work.official_id;
    draft.kind := 'review';
    draft.actor_id := work.reviewer_id;
    draft.outcome := review_assignment.outcome;
    draft.reason := CASE
        WHEN review_assignment.outcome = 'rework' THEN kpi.require_reason(review_assignment.reason, 'Yêu cầu làm lại')
        ELSE nullif(btrim(review_assignment.reason), '')
    END;
    draft.delay_excuse := kpi.optional_reason(review_assignment.delay_excuse, 'Xác nhận chậm do nguyên nhân khách quan');
    draft.quality_excuse := kpi.optional_reason(review_assignment.quality_excuse, 'Xác nhận làm lại do nguyên nhân khách quan');
    RETURN kpi.save_draft(draft);
END
$$;

CREATE FUNCTION handle_unable(task bigint, outcome text, reason text DEFAULT NULL, new_official integer DEFAULT NULL)
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    work kpi.assignments := kpi.task_for(task, 'unable', true);
    span kpi.periods;
    person kpi.officials;
    draft kpi.work_actions;
BEGIN
    IF handle_unable.outcome IS NULL OR handle_unable.outcome NOT IN ('transfer', 'keep') THEN
        RAISE EXCEPTION 'Cách xử lý phải là chuyển việc hoặc giữ người làm';
    END IF;
    draft.assignment_id := work.id;
    draft.official_id := work.official_id;
    draft.kind := 'handle';
    draft.actor_id := work.reviewer_id;
    draft.outcome := handle_unable.outcome;
    IF handle_unable.outcome = 'keep' THEN
        draft.reason := kpi.require_reason(handle_unable.reason, 'Giữ người làm');
        RETURN kpi.save_draft(draft);
    END IF;
    SELECT * INTO span FROM kpi.periods WHERE periods.id = work.period_id;
    SELECT * INTO person FROM kpi.officials WHERE officials.id = new_official;
    IF NOT FOUND OR person.id = work.official_id OR NOT kpi.acts_as_evaluator(person.id) THEN
        RAISE EXCEPTION 'Chỉ chuyển được việc cho công chức khác mà bạn được giao việc';
    END IF;
    IF person.started_on > span.due_to OR person.ended_on < greatest(current_date, span.due_from) THEN
        RAISE EXCEPTION 'Công chức % không công tác trong kỳ này', person.full_name;
    END IF;
    IF person.user_id IS NULL THEN
        RAISE EXCEPTION 'Công chức % chưa có tài khoản đăng nhập', person.full_name;
    END IF;
    draft.new_official_id := person.id;
    draft.reason := nullif(btrim(handle_unable.reason), '');
    RETURN kpi.save_draft(draft);
END
$$;

CREATE FUNCTION decide_request(request bigint, outcome text, reason text DEFAULT NULL) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    caller integer := kpi.me();
    asked kpi.work_requests;
    draft kpi.work_actions;
BEGIN
    SELECT * INTO asked FROM kpi.work_requests WHERE work_requests.id = decide_request.request FOR UPDATE;
    IF NOT FOUND OR caller IS NULL OR asked.reviewer_id IS DISTINCT FROM caller OR NOT kpi.acts_as_evaluator(asked.official_id) THEN
        RAISE EXCEPTION 'Không có đề xuất số % trong danh sách đề xuất bạn duyệt', request USING ERRCODE = 'no_data_found';
    END IF;
    IF kpi.period_status(asked.period_id) <> 'open' THEN
        RAISE EXCEPTION 'Kỳ của đề xuất số % đã chốt', request;
    END IF;
    IF asked.status <> 'pending' THEN
        RAISE EXCEPTION 'Đề xuất số % đã được duyệt', request;
    END IF;
    IF decide_request.outcome IS NULL OR decide_request.outcome NOT IN ('accept', 'reject') THEN
        RAISE EXCEPTION 'Kết quả duyệt đề xuất phải là chấp nhận hoặc từ chối';
    END IF;
    draft.request_id := asked.id;
    draft.official_id := asked.official_id;
    draft.kind := 'decide';
    draft.actor_id := caller;
    draft.outcome := decide_request.outcome;
    draft.reason := CASE
        WHEN decide_request.outcome = 'reject' THEN kpi.require_reason(decide_request.reason, 'Từ chối đề xuất')
        ELSE nullif(btrim(decide_request.reason), '')
    END;
    RETURN kpi.save_draft(draft);
END
$$;

GRANT EXECUTE ON FUNCTION report_assignment(bigint, numeric, uuid[], text), report_unable(bigint, text),
    review_assignment(bigint, text, text, text, text), handle_unable(bigint, text, text, integer),
    decide_request(bigint, text, text) TO kpi_user;
