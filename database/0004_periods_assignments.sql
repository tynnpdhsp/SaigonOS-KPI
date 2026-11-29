-- SPDX-License-Identifier: Apache-2.0
CREATE TABLE periods (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    kind text NOT NULL DEFAULT 'month' CHECK (kind IN ('month', 'quarter')),
    year integer NOT NULL CHECK (year BETWEEN 2000 AND 2100),
    number smallint NOT NULL,
    due_from date NOT NULL,
    due_to date NOT NULL,
    status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
    closed_by text,
    closed_at timestamptz,
    config_version_id integer REFERENCES config_versions (id),
    UNIQUE (kind, year, number),
    CHECK ((kind = 'month' AND number BETWEEN 1 AND 12) OR (kind = 'quarter' AND number BETWEEN 1 AND 4)),
    CHECK (due_to >= due_from),
    CHECK ((status = 'closed') = (closed_at IS NOT NULL AND config_version_id IS NOT NULL))
);

CREATE FUNCTION period_bounds(kind text, year integer, number integer, year_end_day integer, OUT due_from date, OUT due_to date)
LANGUAGE plpgsql IMMUTABLE
SET search_path = ''
AS $$
DECLARE
    first_month integer := CASE WHEN kind = 'month' THEN number ELSE 3 * number - 2 END;
    last_month integer := CASE WHEN kind = 'month' THEN number ELSE 3 * number END;
BEGIN
    due_from := make_date(year, first_month, 1);
    due_to := (make_date(year, last_month, 1) + interval '1 month' - interval '1 day')::date;
    IF first_month = 1 THEN
        due_from := make_date(year - 1, 12, least(year_end_day, 31)) + 1;
    END IF;
    IF last_month = 12 THEN
        due_to := make_date(year, 12, least(year_end_day, 31));
    END IF;
END
$$;

CREATE FUNCTION guard_period() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    bounds record;
BEGIN
    IF TG_OP <> 'INSERT' AND OLD.status = 'closed' THEN
        RAISE EXCEPTION 'Kỳ % đã chốt nên không sửa được', OLD.id;
    END IF;
    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    IF TG_OP = 'UPDATE' AND (NEW.kind, NEW.year, NEW.number, NEW.due_from, NEW.due_to)
        IS DISTINCT FROM (OLD.kind, OLD.year, OLD.number, OLD.due_from, OLD.due_to) THEN
        RAISE EXCEPTION 'Không đổi được loại, năm, số thứ tự hay khoảng hạn của kỳ đã mở';
    END IF;
    IF TG_OP = 'INSERT' THEN
        IF NEW.status <> 'open' THEN
            RAISE EXCEPTION 'Kỳ mới phải ở trạng thái đang mở';
        END IF;
        IF EXISTS (SELECT FROM kpi.periods WHERE periods.year = NEW.year AND periods.kind <> NEW.kind) THEN
            RAISE EXCEPTION 'Năm % đã theo dõi theo kỳ khác, không trộn kỳ tháng và kỳ quý trong một năm', NEW.year;
        END IF;
        SELECT * INTO bounds FROM kpi.period_bounds(NEW.kind, NEW.year, NEW.number, (kpi.current_config()).year_end_day);
        NEW.due_from := bounds.due_from;
        NEW.due_to := bounds.due_to;
    END IF;
    RETURN NEW;
END
$$;
CREATE TRIGGER guard_period BEFORE INSERT OR UPDATE OR DELETE ON periods
    FOR EACH ROW EXECUTE FUNCTION guard_period();
ALTER TABLE periods ENABLE ALWAYS TRIGGER guard_period;

CREATE FUNCTION period_status(period integer) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN (SELECT periods.status FROM kpi.periods WHERE periods.id = period_status.period);

CREATE FUNCTION guard_closed_period() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF (TG_OP <> 'INSERT' AND kpi.period_status(OLD.period_id) = 'closed')
        OR (TG_OP <> 'DELETE' AND kpi.period_status(NEW.period_id) = 'closed') THEN
        RAISE EXCEPTION 'Kỳ đã chốt nên không thêm, sửa hay xóa được dữ liệu của kỳ'
            USING ERRCODE = 'insufficient_privilege';
    END IF;
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END
$$;

CREATE TABLE assignments (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    period_id integer NOT NULL REFERENCES periods (id),
    official_id integer NOT NULL REFERENCES officials (id),
    basis text NOT NULL DEFAULT 'catalog' CHECK (basis IN ('catalog', 'outside', 'hours')),
    product_id integer REFERENCES products (id),
    title text NOT NULL CHECK (title = btrim(title) AND length(title) BETWEEN 1 AND 500),
    output text NOT NULL CHECK (output = btrim(output) AND length(output) BETWEEN 1 AND 200),
    coefficient numeric(6, 1) NOT NULL CHECK (coefficient > 0),
    share numeric(4, 3) NOT NULL DEFAULT 1 CHECK (share > 0 AND share <= 1),
    hours numeric(6, 1) CHECK (hours > 0),
    kind text NOT NULL DEFAULT 'planned' CHECK (kind IN ('planned', 'extra', 'adhoc')),
    quantity numeric(8, 2) NOT NULL CHECK (quantity > 0),
    due_on date NOT NULL,
    assigned_by integer REFERENCES officials (id),
    assigned_at timestamptz NOT NULL DEFAULT now(),
    transferred_from bigint UNIQUE REFERENCES assignments (id),
    transferred boolean NOT NULL DEFAULT false,
    completed_quantity numeric(8, 2) CHECK (completed_quantity >= 0),
    completed_on date,
    approved_by integer REFERENCES officials (id),
    approved_at timestamptz,
    rework_count smallint NOT NULL DEFAULT 0 CHECK (rework_count >= 0),
    delay_excuse text,
    delay_excused_by integer REFERENCES officials (id),
    quality_excuse text,
    quality_excused_by integer REFERENCES officials (id),
    CHECK ((basis = 'catalog') = (product_id IS NOT NULL)),
    CHECK ((basis = 'hours') = (hours IS NOT NULL)),
    CHECK (transferred_from IS NULL OR kind = 'extra'),
    CHECK (completed_quantity <= quantity),
    CHECK (approved_at IS NULL OR (completed_quantity IS NOT NULL AND completed_on IS NOT NULL)),
    CHECK (NOT transferred OR approved_at IS NULL),
    CHECK ((delay_excuse IS NULL) = (delay_excused_by IS NULL)),
    CHECK ((quality_excuse IS NULL) = (quality_excused_by IS NULL))
);
CREATE INDEX assignments_period_official ON assignments (period_id, official_id);

CREATE FUNCTION prepare_assignment() RETURNS trigger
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
            SELECT catalog_products.coefficient, catalog_products.output, catalogs.status, catalogs.year INTO product
            FROM kpi.catalog_products JOIN kpi.catalogs ON catalogs.id = catalog_products.catalog_id
            WHERE catalog_products.id = NEW.product_id;
            IF product.status <> 'approved' THEN
                RAISE EXCEPTION 'Chỉ giao việc theo danh mục đã phê duyệt';
            END IF;
            NEW.coefficient := product.coefficient;
            NEW.output := coalesce(NEW.output, product.output);
        ELSIF NEW.basis = 'hours' THEN
            SELECT catalogs.standard_hours INTO standard_hours
            FROM kpi.catalogs WHERE catalogs.status = 'approved' AND catalogs.year = period.year;
            IF standard_hours IS NULL THEN
                RAISE EXCEPTION 'Danh mục năm % chưa ghi số giờ làm một sản phẩm chuẩn', period.year;
            END IF;
            NEW.coefficient := greatest(round(NEW.hours / standard_hours, 1), 0.1);
        END IF;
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
CREATE TRIGGER a_guard_closed_period BEFORE INSERT OR UPDATE OR DELETE ON assignments
    FOR EACH ROW EXECUTE FUNCTION guard_closed_period();
ALTER TABLE assignments ENABLE ALWAYS TRIGGER a_guard_closed_period;
CREATE TRIGGER b_prepare_assignment BEFORE INSERT OR UPDATE ON assignments
    FOR EACH ROW EXECUTE FUNCTION prepare_assignment();

ALTER TABLE periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE assignments ENABLE ROW LEVEL SECURITY;
CREATE POLICY everyone_reads ON periods FOR SELECT USING (true);
CREATE POLICY viewer_reads ON assignments FOR SELECT USING (official_id = ANY ((SELECT kpi.visible_officials())::integer[]));
CREATE POLICY evaluator_assigns ON assignments FOR INSERT WITH CHECK (kpi.acts_as_evaluator(official_id));
CREATE POLICY evaluator_updates ON assignments FOR UPDATE
    USING (kpi.acts_as_evaluator(official_id)) WITH CHECK (kpi.acts_as_evaluator(official_id));
CREATE POLICY evaluator_deletes ON assignments FOR DELETE USING (kpi.acts_as_evaluator(official_id) AND approved_at IS NULL);

CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON periods FOR EACH ROW EXECUTE FUNCTION core.audit();
CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON assignments FOR EACH ROW EXECUTE FUNCTION core.audit();

GRANT SELECT ON periods TO kpi_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON assignments TO kpi_user;
GRANT USAGE ON SEQUENCE assignments_id_seq TO kpi_user;
