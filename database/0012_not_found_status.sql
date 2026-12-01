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
        RAISE EXCEPTION 'Không có việc số % trong danh sách việc %', task, CASE WHEN reviewer THEN 'bạn duyệt' ELSE 'của bạn' END
            USING ERRCODE = 'PT404';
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

CREATE OR REPLACE FUNCTION decide_request(request bigint, outcome text, reason text DEFAULT NULL) RETURNS bigint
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
        RAISE EXCEPTION 'Không có đề xuất số % trong danh sách đề xuất bạn duyệt', request USING ERRCODE = 'PT404';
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
