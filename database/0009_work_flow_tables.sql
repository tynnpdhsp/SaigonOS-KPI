-- SPDX-License-Identifier: Apache-2.0
ALTER TABLE officials ADD COLUMN email text CHECK (
    length(email) <= 254
    AND email ~ '^[A-Za-z0-9.!#$%&''*+/=?^_`{|}~-]+@[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$'
);

ALTER TABLE products ADD COLUMN needs_file boolean NOT NULL DEFAULT true;

CREATE OR REPLACE VIEW catalog_products WITH (security_invoker = true) AS
SELECT products.id,
    products.catalog_id,
    products.level,
    products.task,
    products.detail,
    products.output,
    products.points,
    products.is_standard,
    complexity_groups.max_points,
    kpi.coefficient(products.points, standard.points) AS coefficient,
    products.needs_file
FROM kpi.products
JOIN kpi.complexity_groups USING (catalog_id, level)
LEFT JOIN kpi.products AS standard ON standard.catalog_id = products.catalog_id AND standard.is_standard;

ALTER TABLE assignments
    ADD COLUMN outside_reason text CHECK (length(outside_reason) <= 1000),
    ADD COLUMN needs_file boolean NOT NULL DEFAULT true,
    ADD COLUMN stage text NOT NULL DEFAULT 'draft'
        CHECK (stage IN ('draft', 'open', 'submitted', 'unable', 'approved', 'transferred')),
    ADD COLUMN reviewer_id integer REFERENCES officials (id),
    ADD COLUMN opened_at timestamptz;

ALTER TABLE assignments DISABLE TRIGGER a_guard_closed_period;
UPDATE assignments SET stage = CASE WHEN transferred THEN 'transferred' ELSE 'approved' END
WHERE transferred OR approved_at IS NOT NULL;
ALTER TABLE assignments ENABLE ALWAYS TRIGGER a_guard_closed_period;

ALTER TABLE assignments
    ADD CONSTRAINT assignments_stage_approved CHECK ((stage = 'approved') = (approved_at IS NOT NULL)),
    ADD CONSTRAINT assignments_stage_transferred CHECK ((stage = 'transferred') = transferred);

CREATE OR REPLACE FUNCTION prepare_assignment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    period kpi.periods;
    person kpi.officials;
    product record;
    standard_hours numeric;
    reason_length integer := (kpi.current_config()).min_reason_length;
BEGIN
    IF TG_OP = 'UPDATE' AND (
        NEW.period_id, NEW.official_id, NEW.basis, NEW.product_id, NEW.coefficient, NEW.share, NEW.hours,
        NEW.kind, NEW.transferred_from, NEW.assigned_by, NEW.assigned_at
    ) IS DISTINCT FROM (
        OLD.period_id, OLD.official_id, OLD.basis, OLD.product_id, OLD.coefficient, OLD.share, OLD.hours,
        OLD.kind, OLD.transferred_from, OLD.assigned_by, OLD.assigned_at
    ) THEN
        RAISE EXCEPTION 'Không đổi được kỳ, người nhận, sản phẩm, hệ số, tỷ trọng hay loại của việc đã giao';
    END IF;
    IF TG_OP = 'UPDATE' AND OLD.approved_at IS NOT NULL
        AND (NEW.quantity, NEW.due_on) IS DISTINCT FROM (OLD.quantity, OLD.due_on) THEN
        RAISE EXCEPTION 'Không đổi được số lượng giao hay hạn của việc đã duyệt kết quả';
    END IF;
    SELECT * INTO period FROM kpi.periods WHERE periods.id = NEW.period_id;
    SELECT * INTO person FROM kpi.officials WHERE officials.id = NEW.official_id;
    IF NEW.due_on NOT BETWEEN period.due_from AND period.due_to THEN
        RAISE EXCEPTION 'Hạn % nằm ngoài kỳ, kỳ này tính các việc có hạn từ % đến %', NEW.due_on, period.due_from, period.due_to;
    END IF;
    IF person.started_on > period.due_to OR person.ended_on < period.due_from THEN
        RAISE EXCEPTION 'Công chức không công tác trong kỳ này';
    END IF;
    IF TG_OP = 'INSERT' THEN
        NEW.assigned_by := coalesce(kpi.me(), NEW.assigned_by);
        IF NEW.basis = 'catalog' THEN
            SELECT catalog_products.coefficient, catalog_products.output, catalog_products.needs_file, catalogs.status
            INTO product
            FROM kpi.catalog_products JOIN kpi.catalogs ON catalogs.id = catalog_products.catalog_id
            WHERE catalog_products.id = NEW.product_id;
            IF product.status IS DISTINCT FROM 'approved' THEN
                RAISE EXCEPTION 'Chỉ giao việc theo danh mục đã phê duyệt';
            END IF;
            NEW.coefficient := product.coefficient;
            NEW.output := coalesce(NEW.output, product.output);
            NEW.needs_file := product.needs_file;
        ELSIF NEW.basis = 'hours' THEN
            SELECT catalogs.standard_hours INTO standard_hours
            FROM kpi.catalogs WHERE catalogs.status = 'approved' AND catalogs.year = period.year;
            IF standard_hours IS NULL THEN
                RAISE EXCEPTION 'Danh mục năm % chưa ghi số giờ làm một sản phẩm chuẩn', period.year;
            END IF;
            NEW.coefficient := greatest(round(NEW.hours / standard_hours, 1), 0.1);
        END IF;
    END IF;
    IF NEW.basis = 'outside' AND (TG_OP = 'INSERT' OR NEW.outside_reason IS DISTINCT FROM OLD.outside_reason)
        AND length(btrim(coalesce(NEW.outside_reason, ''))) < reason_length THEN
        RAISE EXCEPTION 'Giao việc ngoài danh mục phải ghi lý do dài ít nhất % ký tự', reason_length;
    END IF;
    IF NEW.approved_at IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.approved_at IS NULL) THEN
        NEW.approved_by := coalesce(kpi.me(), NEW.approved_by);
    END IF;
    IF NEW.delay_excuse IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.delay_excuse IS DISTINCT FROM NEW.delay_excuse) THEN
        NEW.delay_excused_by := coalesce(kpi.me(), NEW.delay_excused_by);
        IF length(btrim(NEW.delay_excuse)) < reason_length THEN
            RAISE EXCEPTION 'Lý do khách quan phải dài ít nhất % ký tự', reason_length;
        END IF;
    END IF;
    IF NEW.quality_excuse IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.quality_excuse IS DISTINCT FROM NEW.quality_excuse) THEN
        NEW.quality_excused_by := coalesce(kpi.me(), NEW.quality_excused_by);
        IF length(btrim(NEW.quality_excuse)) < reason_length THEN
            RAISE EXCEPTION 'Lý do khách quan phải dài ít nhất % ký tự', reason_length;
        END IF;
    END IF;
    RETURN NEW;
END
$$;

CREATE FUNCTION by_flow() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN coalesce(current_setting('kpi.flow', true), '') = 'on';

CREATE FUNCTION guard_assignment_flow() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        IF OLD.opened_at IS NOT NULL AND NOT kpi.by_flow() THEN
            RAISE EXCEPTION 'Việc đã gửi cho công chức nên không xóa được';
        END IF;
        RETURN OLD;
    END IF;
    IF NOT kpi.by_flow() AND (
        NEW.completed_quantity, NEW.completed_on, NEW.approved_by, NEW.approved_at, NEW.rework_count,
        NEW.delay_excuse, NEW.delay_excused_by, NEW.quality_excuse, NEW.quality_excused_by, NEW.transferred,
        NEW.stage, NEW.reviewer_id, NEW.opened_at
    ) IS DISTINCT FROM (
        CASE WHEN TG_OP = 'UPDATE' THEN OLD.completed_quantity END,
        CASE WHEN TG_OP = 'UPDATE' THEN OLD.completed_on END,
        CASE WHEN TG_OP = 'UPDATE' THEN OLD.approved_by END,
        CASE WHEN TG_OP = 'UPDATE' THEN OLD.approved_at END,
        CASE WHEN TG_OP = 'UPDATE' THEN OLD.rework_count ELSE 0 END,
        CASE WHEN TG_OP = 'UPDATE' THEN OLD.delay_excuse END,
        CASE WHEN TG_OP = 'UPDATE' THEN OLD.delay_excused_by END,
        CASE WHEN TG_OP = 'UPDATE' THEN OLD.quality_excuse END,
        CASE WHEN TG_OP = 'UPDATE' THEN OLD.quality_excused_by END,
        CASE WHEN TG_OP = 'UPDATE' THEN OLD.transferred ELSE false END,
        CASE WHEN TG_OP = 'UPDATE' THEN OLD.stage ELSE 'draft' END,
        CASE WHEN TG_OP = 'UPDATE' THEN OLD.reviewer_id END,
        CASE WHEN TG_OP = 'UPDATE' THEN OLD.opened_at END
    ) THEN
        RAISE EXCEPTION 'Kết quả của việc chỉ được ghi qua quy trình giao việc' USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF TG_OP = 'UPDATE' AND OLD.opened_at IS NOT NULL
        AND (NEW.title, NEW.output, NEW.quantity, NEW.due_on, NEW.outside_reason, NEW.needs_file)
            IS DISTINCT FROM (OLD.title, OLD.output, OLD.quantity, OLD.due_on, OLD.outside_reason, OLD.needs_file) THEN
        RAISE EXCEPTION 'Việc đã gửi cho công chức nên không sửa được nội dung, số lượng hay hạn';
    END IF;
    RETURN NEW;
END
$$;
CREATE TRIGGER c_guard_assignment_flow BEFORE INSERT OR UPDATE OR DELETE ON assignments
    FOR EACH ROW EXECUTE FUNCTION guard_assignment_flow();
ALTER TABLE assignments ENABLE ALWAYS TRIGGER c_guard_assignment_flow;

DROP POLICY evaluator_deletes ON assignments;
CREATE POLICY evaluator_deletes ON assignments FOR DELETE
    USING (kpi.acts_as_evaluator(official_id) AND approved_at IS NULL AND opened_at IS NULL);

CREATE TABLE work_requests (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    period_id integer NOT NULL REFERENCES periods (id),
    official_id integer NOT NULL REFERENCES officials (id),
    product_id integer REFERENCES products (id),
    title text NOT NULL CHECK (title = btrim(title) AND length(title) BETWEEN 1 AND 500),
    output text NOT NULL CHECK (output = btrim(output) AND length(output) BETWEEN 1 AND 200),
    coefficient numeric(6, 1) CHECK (coefficient > 0),
    quantity numeric(8, 2) NOT NULL CHECK (quantity > 0),
    due_on date NOT NULL,
    reason text NOT NULL CHECK (length(reason) <= 1000),
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
    reviewer_id integer REFERENCES officials (id),
    assignment_id bigint UNIQUE REFERENCES assignments (id),
    created_at timestamptz NOT NULL DEFAULT now(),
    opened_at timestamptz,
    decided_at timestamptz,
    CHECK ((product_id IS NULL) <> (coefficient IS NULL)),
    CHECK ((status = 'accepted') = (assignment_id IS NOT NULL)),
    CHECK ((status = 'pending') = (decided_at IS NULL)),
    CHECK (status = 'pending' OR opened_at IS NOT NULL)
);
CREATE INDEX work_requests_period_official ON work_requests (period_id, official_id);

CREATE FUNCTION prepare_work_request() RETURNS trigger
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
    NEW.created_at := now();
    RETURN NEW;
END
$$;
CREATE TRIGGER a_guard_closed_period BEFORE INSERT OR UPDATE OR DELETE ON work_requests
    FOR EACH ROW EXECUTE FUNCTION guard_closed_period();
ALTER TABLE work_requests ENABLE ALWAYS TRIGGER a_guard_closed_period;
CREATE TRIGGER b_prepare_work_request BEFORE INSERT OR UPDATE OR DELETE ON work_requests
    FOR EACH ROW EXECUTE FUNCTION prepare_work_request();
ALTER TABLE work_requests ENABLE ALWAYS TRIGGER b_prepare_work_request;

CREATE TABLE work_actions (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    assignment_id bigint REFERENCES assignments (id),
    request_id bigint REFERENCES work_requests (id),
    official_id integer NOT NULL REFERENCES officials (id),
    kind text NOT NULL CHECK (kind IN ('report', 'unable', 'review', 'handle', 'decide')),
    actor_id integer NOT NULL REFERENCES officials (id),
    completed_quantity numeric(8, 2) CHECK (completed_quantity > 0),
    note text CHECK (length(note) <= 2000),
    files uuid[] NOT NULL DEFAULT '{}' CHECK (cardinality(files) <= 20),
    outcome text,
    reason text CHECK (length(reason) <= 2000),
    delay_excuse text CHECK (length(delay_excuse) <= 1000),
    quality_excuse text CHECK (length(quality_excuse) <= 1000),
    new_official_id integer REFERENCES officials (id),
    saved_at timestamptz NOT NULL DEFAULT now(),
    committed_at timestamptz,
    CHECK ((assignment_id IS NULL) <> (request_id IS NULL)),
    CHECK ((kind = 'decide') = (request_id IS NOT NULL)),
    CHECK ((kind = 'report') = (completed_quantity IS NOT NULL)),
    CHECK ((kind IN ('review', 'handle', 'decide')) = (outcome IS NOT NULL)),
    CHECK (outcome IS NULL OR (kind, outcome) IN (
        ('review', 'approve'), ('review', 'rework'), ('handle', 'transfer'), ('handle', 'keep'), ('decide', 'accept'), ('decide', 'reject')
    )),
    CHECK ((outcome IS NOT DISTINCT FROM 'transfer') = (new_official_id IS NOT NULL))
);
CREATE UNIQUE INDEX work_actions_one_draft ON work_actions (assignment_id, request_id, kind) NULLS NOT DISTINCT
    WHERE committed_at IS NULL;
CREATE INDEX work_actions_assignment ON work_actions (assignment_id);
CREATE INDEX work_actions_request ON work_actions (request_id);

CREATE FUNCTION guard_work_action() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF TG_OP <> 'INSERT' AND OLD.committed_at IS NOT NULL THEN
        RAISE EXCEPTION 'Thao tác đã ghi chính thức nên không sửa hay xóa được';
    END IF;
    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    IF NEW.committed_at IS NOT NULL AND NOT kpi.by_flow() THEN
        RAISE EXCEPTION 'Thao tác chỉ được ghi chính thức qua quy trình giao việc' USING ERRCODE = 'insufficient_privilege';
    END IF;
    RETURN NEW;
END
$$;
CREATE TRIGGER guard_work_action BEFORE INSERT OR UPDATE OR DELETE ON work_actions
    FOR EACH ROW EXECUTE FUNCTION guard_work_action();
ALTER TABLE work_actions ENABLE ALWAYS TRIGGER guard_work_action;

ALTER TABLE work_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_actions ENABLE ROW LEVEL SECURITY;
CREATE POLICY viewer_reads ON work_requests FOR SELECT USING (official_id = ANY ((SELECT kpi.visible_officials())::integer[]));
CREATE POLICY self_requests ON work_requests FOR INSERT WITH CHECK (official_id = kpi.me());
CREATE POLICY self_withdraws ON work_requests FOR DELETE USING (official_id = kpi.me() AND opened_at IS NULL);
CREATE POLICY viewer_reads ON work_actions FOR SELECT USING (official_id = ANY ((SELECT kpi.visible_officials())::integer[]));

CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON work_requests FOR EACH ROW EXECUTE FUNCTION core.audit();
CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON work_actions FOR EACH ROW EXECUTE FUNCTION core.audit();

GRANT SELECT, INSERT, DELETE ON work_requests TO kpi_user;
GRANT USAGE ON SEQUENCE work_requests_id_seq TO kpi_user;
GRANT SELECT ON work_actions TO kpi_user;
