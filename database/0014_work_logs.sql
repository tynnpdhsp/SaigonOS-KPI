-- SPDX-License-Identifier: Apache-2.0
CREATE TABLE work_logs (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    assignment_id bigint NOT NULL REFERENCES assignments (id),
    period_id integer NOT NULL REFERENCES periods (id),
    official_id integer NOT NULL REFERENCES officials (id),
    logged_on date NOT NULL DEFAULT current_date,
    hours numeric(3, 1) NOT NULL CHECK (hours > 0 AND hours <= 24),
    content text NOT NULL CHECK (content = btrim(content) AND length(content) BETWEEN 1 AND 1000),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX work_logs_assignment ON work_logs (assignment_id);
CREATE INDEX work_logs_official_day ON work_logs (official_id, logged_on);

CREATE FUNCTION prepare_work_log() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    work kpi.assignments;
    logged numeric;
BEGIN
    IF TG_OP = 'UPDATE' THEN
        RAISE EXCEPTION 'Nhật ký đã ghi nên không sửa được. Có thể xóa rồi ghi lại trong ngày';
    END IF;
    IF TG_OP = 'DELETE' THEN
        SELECT * INTO work FROM kpi.assignments WHERE assignments.id = OLD.assignment_id;
        IF OLD.logged_on <> current_date OR work.stage <> 'open' THEN
            RAISE EXCEPTION 'Chỉ xóa được nhật ký ghi trong hôm nay của công việc đang thực hiện';
        END IF;
        RETURN OLD;
    END IF;
    SELECT * INTO work FROM kpi.assignments WHERE assignments.id = NEW.assignment_id;
    IF NOT kpi.by_flow() THEN
        IF work.id IS NULL OR work.official_id IS DISTINCT FROM kpi.me() THEN
            RAISE EXCEPTION 'Không có công việc số % trong danh sách công việc của bạn', NEW.assignment_id USING ERRCODE = 'PT404';
        END IF;
        IF work.stage <> 'open' THEN
            RAISE EXCEPTION 'Chỉ ghi nhật ký cho công việc đang thực hiện. Công việc số % %', work.id, kpi.stage_label(work.stage);
        END IF;
        NEW.logged_on := current_date;
        NEW.created_at := now();
    END IF;
    IF kpi.period_status(work.period_id) = 'closed' THEN
        RAISE EXCEPTION 'Kỳ đã chốt nên không thêm, sửa hay xóa được dữ liệu của kỳ' USING ERRCODE = 'insufficient_privilege';
    END IF;
    NEW.official_id := work.official_id;
    NEW.period_id := work.period_id;
    NEW.content := btrim(NEW.content);
    IF coalesce(NEW.content, '') = '' THEN
        RAISE EXCEPTION 'Hãy ghi nội dung công việc đã làm';
    END IF;
    IF NEW.hours IS NULL OR NEW.hours <= 0 OR NEW.hours > 24 THEN
        RAISE EXCEPTION 'Số giờ phải lớn hơn 0 và không quá 24';
    END IF;
    PERFORM FROM kpi.officials WHERE officials.id = NEW.official_id FOR NO KEY UPDATE;
    SELECT coalesce(sum(work_logs.hours), 0) INTO logged
    FROM kpi.work_logs
    WHERE work_logs.official_id = NEW.official_id AND work_logs.logged_on = NEW.logged_on;
    IF logged + NEW.hours > 24 THEN
        RAISE EXCEPTION 'Ngày % đã ghi % giờ, ghi thêm % giờ sẽ vượt 24 giờ',
            kpi.day_text(NEW.logged_on), kpi.amount(logged), kpi.amount(NEW.hours);
    END IF;
    RETURN NEW;
END
$$;
CREATE TRIGGER a_guard_closed_period BEFORE INSERT OR UPDATE OR DELETE ON work_logs
    FOR EACH ROW EXECUTE FUNCTION guard_closed_period();
ALTER TABLE work_logs ENABLE ALWAYS TRIGGER a_guard_closed_period;
CREATE TRIGGER b_prepare_work_log BEFORE INSERT OR UPDATE OR DELETE ON work_logs
    FOR EACH ROW EXECUTE FUNCTION prepare_work_log();
ALTER TABLE work_logs ENABLE ALWAYS TRIGGER b_prepare_work_log;

CREATE FUNCTION announce_work_log() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    entry kpi.work_logs;
BEGIN
    IF TG_OP = 'DELETE' THEN
        entry := OLD;
    ELSE
        entry := NEW;
    END IF;
    IF NOT kpi.by_flow() THEN
        PERFORM kpi.publish_change(
            ARRAY[entry.official_id, (SELECT assignments.reviewer_id FROM kpi.assignments WHERE assignments.id = entry.assignment_id)],
            jsonb_build_object('assignment', entry.assignment_id)
        );
    END IF;
    RETURN NULL;
END
$$;
CREATE TRIGGER announce AFTER INSERT OR DELETE ON work_logs FOR EACH ROW EXECUTE FUNCTION announce_work_log();

ALTER TABLE work_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY viewer_reads ON work_logs FOR SELECT USING (official_id = ANY ((SELECT kpi.visible_officials())::integer[]));
CREATE POLICY self_logs ON work_logs FOR INSERT WITH CHECK (official_id = (SELECT kpi.me()));
CREATE POLICY self_removes ON work_logs FOR DELETE USING (official_id = (SELECT kpi.me()) AND logged_on = current_date);

CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON work_logs FOR EACH ROW EXECUTE FUNCTION core.audit();

GRANT SELECT, INSERT, DELETE ON work_logs TO kpi_user;
GRANT USAGE ON SEQUENCE work_logs_id_seq TO kpi_user;
