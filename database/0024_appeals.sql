-- SPDX-License-Identifier: Apache-2.0
ALTER TABLE appeals ADD COLUMN opened_at timestamptz;

CREATE FUNCTION appeal_resolver(official integer, period integer) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN CASE WHEN period IS NOT NULL THEN kpi.evaluator_of(official) ELSE kpi.rater_of(official) END;

CREATE FUNCTION appeal_subject(item kpi.appeals) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN coalesce(
    (
        SELECT CASE periods.kind WHEN 'quarter' THEN 'kết quả quý ' ELSE 'kết quả tháng ' END || periods.number || '/' || periods.year
        FROM kpi.periods WHERE periods.id = (item).period_id
    ),
    'xếp loại chất lượng năm ' || (item).year
);

CREATE FUNCTION appeal_link(appeal integer) RETURNS text
LANGUAGE sql IMMUTABLE
SET search_path = ''
RETURN '/apps/kpi/appeals/' || appeal;

CREATE OR REPLACE FUNCTION prepare_appeal() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NOT kpi.by_flow() THEN
            IF NEW.status <> 'open' OR NEW.opened_at IS NOT NULL OR NEW.response IS NOT NULL
                OR NEW.responded_by IS NOT NULL OR NEW.responded_at IS NOT NULL THEN
                RAISE EXCEPTION 'Kiến nghị mới chỉ ghi nội dung và kết quả được kiến nghị' USING ERRCODE = 'insufficient_privilege';
            END IF;
            NEW.received_on := current_date;
        END IF;
        IF NEW.period_id IS NOT NULL THEN
            IF kpi.period_status(NEW.period_id) IS DISTINCT FROM 'closed' OR NOT EXISTS (
                SELECT FROM kpi.period_results
                WHERE period_results.period_id = NEW.period_id AND period_results.official_id = NEW.official_id
                    AND period_results.total IS NOT NULL
            ) THEN
                RAISE EXCEPTION 'Chỉ kiến nghị được về kết quả của tháng đã tổng hợp, khóa và có điểm';
            END IF;
        ELSIF NOT EXISTS (
            SELECT FROM kpi.annual_ratings
            WHERE annual_ratings.official_id = NEW.official_id AND annual_ratings.year = NEW.year
        ) THEN
            RAISE EXCEPTION 'Chỉ kiến nghị được về xếp loại chất lượng năm đã có quyết định';
        END IF;
        IF kpi.appeal_resolver(NEW.official_id, NEW.period_id) IS NULL THEN
            RAISE EXCEPTION 'Chưa có người có thẩm quyền giải quyết kiến nghị này';
        END IF;
        NEW.due_on := kpi.add_working_days(NEW.received_on, (kpi.current_config()).appeal_days);
        RETURN NEW;
    END IF;
    IF (NEW.official_id, NEW.period_id, NEW.year, NEW.content)
        IS DISTINCT FROM (OLD.official_id, OLD.period_id, OLD.year, OLD.content) THEN
        RAISE EXCEPTION 'Không sửa được nội dung của kiến nghị';
    END IF;
    IF (NEW.received_on, NEW.due_on, NEW.opened_at) IS DISTINCT FROM (OLD.received_on, OLD.due_on, OLD.opened_at) THEN
        IF NOT kpi.by_flow() OR OLD.opened_at IS NOT NULL OR NEW.opened_at IS NULL THEN
            RAISE EXCEPTION 'Ngày nhận và hạn giải quyết chỉ được ghi một lần, khi kiến nghị được gửi';
        END IF;
        NEW.due_on := kpi.add_working_days(NEW.received_on, (kpi.current_config()).appeal_days);
    END IF;
    IF (NEW.status, NEW.response, NEW.responded_by, NEW.responded_at)
        IS NOT DISTINCT FROM (OLD.status, OLD.response, OLD.responded_by, OLD.responded_at) THEN
        RETURN NEW;
    END IF;
    IF OLD.status <> 'open' THEN
        RAISE EXCEPTION 'Kiến nghị đã được giải quyết';
    END IF;
    IF NEW.status = 'open' THEN
        RAISE EXCEPTION 'Trả lời kiến nghị phải ghi kết quả giải quyết';
    END IF;
    IF NEW.opened_at IS NULL THEN
        RAISE EXCEPTION 'Kiến nghị chưa được gửi nên chưa giải quyết được';
    END IF;
    IF NOT kpi.long_enough(NEW.response) THEN
        RAISE EXCEPTION 'Trả lời kiến nghị phải dài ít nhất % ký tự', (kpi.current_config()).min_reason_length;
    END IF;
    IF NOT kpi.by_flow() THEN
        NEW.responded_by := kpi.me();
        NEW.responded_at := now();
    END IF;
    RETURN NEW;
END
$$;

SET LOCAL kpi.flow = 'on';
UPDATE appeals SET opened_at = received_on::timestamptz;
SET LOCAL kpi.flow = '';

CREATE UNIQUE INDEX appeals_one_open_period ON appeals (official_id, period_id) WHERE status = 'open' AND period_id IS NOT NULL;
CREATE UNIQUE INDEX appeals_one_open_year ON appeals (official_id, year) WHERE status = 'open' AND year IS NOT NULL;

DROP POLICY rater_answers ON appeals;
REVOKE UPDATE ON appeals FROM kpi_user;

CREATE VIEW appeal_cases WITH (security_invoker = true) AS
SELECT appeals.id,
    appeals.official_id,
    appeals.period_id,
    periods.kind AS period_kind,
    periods.number AS period_number,
    coalesce(periods.year, appeals.year) AS year,
    appeals.content,
    appeals.received_on,
    appeals.due_on,
    appeals.opened_at,
    appeals.status,
    appeals.response,
    appeals.responded_by,
    appeals.responded_at,
    kpi.appeal_resolver(appeals.official_id, appeals.period_id) AS resolver_id
FROM kpi.appeals
LEFT JOIN kpi.periods ON periods.id = appeals.period_id;

CREATE FUNCTION begin_appeal(variables jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    item kpi.appeals;
    resolver integer;
BEGIN
    SELECT * INTO item FROM kpi.appeals WHERE appeals.id = (variables ->> 'appeal_id')::integer FOR UPDATE;
    resolver := kpi.appeal_resolver(item.official_id, item.period_id);
    IF item.id IS NULL OR item.status <> 'open' OR item.opened_at IS NOT NULL
        OR kpi.user_of(item.official_id) IS DISTINCT FROM variables ->> 'initiator' OR kpi.user_of(resolver) IS NULL THEN
        RETURN jsonb_build_object('valid', false);
    END IF;
    SET LOCAL kpi.flow = 'on';
    UPDATE kpi.appeals SET opened_at = now(), received_on = current_date
    WHERE appeals.id = item.id
    RETURNING * INTO item;
    SET LOCAL kpi.flow = '';
    PERFORM kpi.send_notice(
        resolver,
        'appeal:' || item.id || ':open',
        format('Kiến nghị số %s chờ giải quyết, hạn %s', item.id, kpi.day_text(item.due_on)),
        kpi.appeal_link(item.id),
        true,
        format('%s kiến nghị về %s: %s', kpi.name_of(item.official_id), kpi.appeal_subject(item), item.content)
    );
    PERFORM kpi.publish_change(ARRAY[item.official_id, resolver], jsonb_build_object('appeal', item.id));
    RETURN jsonb_build_object(
        'valid', true,
        'resolver', kpi.user_of(resolver),
        'overdue_at', kpi.utc_text((item.due_on + 1)::timestamptz + interval '8 hours')
    );
END
$$;

CREATE FUNCTION report_appeal_overdue(variables jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    item kpi.appeals;
    planned timestamptz := (variables ->> 'overdue_at')::timestamptz;
    resolver integer;
    person integer;
BEGIN
    SELECT * INTO item FROM kpi.appeals WHERE appeals.id = (variables ->> 'appeal_id')::integer;
    IF item.id IS NULL OR item.status <> 'open' THEN
        RETURN NULL;
    END IF;
    resolver := kpi.appeal_resolver(item.official_id, item.period_id);
    FOREACH person IN ARRAY ARRAY[resolver, kpi.evaluator_of(resolver)] LOOP
        CONTINUE WHEN person IS NULL;
        PERFORM kpi.send_notice(
            person,
            'appeal:' || item.id || ':overdue',
            format('Kiến nghị số %s đã quá hạn giải quyết ngày %s', item.id, kpi.day_text(item.due_on)),
            kpi.appeal_link(item.id),
            kpi.telegram_in_time(planned, variables),
            format(
                'Kiến nghị của %s về %s đã quá hạn giải quyết ngày %s. Người giải quyết: %s.',
                kpi.name_of(item.official_id), kpi.appeal_subject(item), kpi.day_text(item.due_on), kpi.name_of(resolver)
            )
        );
    END LOOP;
    RETURN NULL;
END
$$;

GRANT SELECT ON appeal_cases TO kpi_user;
GRANT EXECUTE ON FUNCTION appeal_resolver(integer, integer) TO kpi_user;
GRANT EXECUTE ON FUNCTION begin_appeal(jsonb), report_appeal_overdue(jsonb) TO workflow;
