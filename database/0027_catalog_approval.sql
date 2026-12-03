-- SPDX-License-Identifier: Apache-2.0
ALTER TABLE catalogs DROP CONSTRAINT catalogs_status_check;
ALTER TABLE catalogs
    ADD CONSTRAINT catalogs_status_check CHECK (status IN ('draft', 'submitted', 'approved')),
    ADD COLUMN submitted_by integer REFERENCES officials (id),
    ADD COLUMN submitted_at timestamptz,
    ADD CONSTRAINT catalogs_submitted CHECK (status <> 'submitted' OR submitted_at IS NOT NULL);
CREATE UNIQUE INDEX catalogs_one_submitted ON catalogs (year) WHERE status = 'submitted';

CREATE TABLE catalog_reviews (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    catalog_id integer NOT NULL REFERENCES catalogs (id) ON DELETE CASCADE,
    action text NOT NULL CHECK (action IN ('submit', 'return', 'approve')),
    reason text CHECK (length(reason) <= 4000),
    acted_by integer REFERENCES officials (id),
    acted_at timestamptz NOT NULL DEFAULT now(),
    CHECK ((action = 'return') = (reason IS NOT NULL))
);
CREATE INDEX catalog_reviews_catalog ON catalog_reviews (catalog_id, id);

CREATE FUNCTION catalog_link(catalog integer) RETURNS text
LANGUAGE sql IMMUTABLE
SET search_path = ''
RETURN '/apps/kpi/catalogs/' || catalog;

CREATE FUNCTION catalog_reviewers() RETURNS integer[]
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN (
    SELECT coalesce(array_agg(officials.id ORDER BY officials.id), '{}')
    FROM kpi.officials
    WHERE officials.role = 'head' AND kpi.is_managing(officials.unit_id)
        AND (officials.ended_on IS NULL OR officials.ended_on >= current_date)
);

CREATE FUNCTION is_superior() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN core.has_role('kpi.cap-tren') AND coalesce(kpi.me() = ANY (kpi.catalog_reviewers()), false);

CREATE OR REPLACE FUNCTION guard_catalog() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    standards integer;
    smallest numeric;
    reviewing boolean := current_setting('kpi.catalog_review', true)
        IS NOT DISTINCT FROM (CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END)::text;
BEGIN
    IF TG_OP <> 'INSERT' AND OLD.status = 'approved' THEN
        RAISE EXCEPTION 'Danh mục % đã được phê duyệt nên không sửa được. Hãy lập danh mục mới', OLD.id;
    END IF;
    IF TG_OP = 'INSERT' AND NEW.status <> 'draft' THEN
        RAISE EXCEPTION 'Danh mục mới phải ở trạng thái nháp';
    END IF;
    IF TG_OP <> 'INSERT' AND OLD.status = 'submitted' AND NOT reviewing AND NOT kpi.by_flow() THEN
        RAISE EXCEPTION 'Danh mục % đang chờ phê duyệt nên không sửa được', OLD.id;
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.status <> OLD.status AND NOT reviewing AND NOT kpi.by_flow() THEN
        RAISE EXCEPTION 'Danh mục chỉ được trình, trả lại và phê duyệt bằng các hàm submit_catalog, return_catalog, approve_catalog';
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.status IN ('submitted', 'approved') AND OLD.status = 'draft' THEN
        SELECT count(*) INTO standards FROM kpi.products WHERE products.catalog_id = NEW.id AND products.is_standard;
        IF standards <> 1 THEN
            RAISE EXCEPTION 'Danh mục phải có đúng một sản phẩm chuẩn trước khi trình và phê duyệt';
        END IF;
        SELECT min(catalog_products.coefficient) INTO smallest
        FROM kpi.catalog_products WHERE catalog_products.catalog_id = NEW.id;
        IF smallest < 0.1 THEN
            RAISE EXCEPTION 'Có sản phẩm có hệ số quy đổi nhỏ hơn 0,1 sau khi làm tròn';
        END IF;
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.status <> OLD.status AND NEW.status IN ('submitted', 'approved') AND EXISTS (
        SELECT FROM kpi.catalogs WHERE catalogs.year = NEW.year AND catalogs.status = 'approved' AND catalogs.id <> NEW.id
    ) THEN
        RAISE EXCEPTION 'Năm % đã có danh mục được phê duyệt', NEW.year;
    END IF;
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END
$$;

CREATE OR REPLACE FUNCTION guard_catalog_content() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    limit_points numeric;
    states text[] := ARRAY[
        CASE WHEN TG_OP <> 'INSERT' THEN kpi.catalog_status(OLD.catalog_id) END,
        CASE WHEN TG_OP <> 'DELETE' THEN kpi.catalog_status(NEW.catalog_id) END
    ];
BEGIN
    IF 'approved' = ANY (states) THEN
        RAISE EXCEPTION 'Danh mục đã được phê duyệt nên không sửa được. Hãy lập danh mục mới';
    END IF;
    IF 'submitted' = ANY (states) THEN
        RAISE EXCEPTION 'Danh mục đang chờ phê duyệt nên không sửa được';
    END IF;
    IF TG_TABLE_NAME = 'products' AND TG_OP <> 'DELETE' THEN
        SELECT complexity_groups.max_points INTO limit_points
        FROM kpi.complexity_groups
        WHERE complexity_groups.catalog_id = NEW.catalog_id AND complexity_groups.level = NEW.level;
        IF NEW.points > limit_points THEN
            RAISE EXCEPTION 'Điểm % vượt khung điểm tối đa % của nhóm %', NEW.points, limit_points, NEW.level;
        END IF;
    END IF;
    IF TG_TABLE_NAME = 'complexity_groups' AND TG_OP = 'UPDATE' THEN
        IF EXISTS (
            SELECT FROM kpi.products
            WHERE products.catalog_id = NEW.catalog_id AND products.level = NEW.level AND products.points > NEW.max_points
        ) THEN
            RAISE EXCEPTION 'Nhóm % có sản phẩm vượt khung điểm mới %', NEW.level, NEW.max_points;
        END IF;
    END IF;
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END
$$;

CREATE FUNCTION personnel_catalog(catalog integer) RETURNS kpi.catalogs
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    target kpi.catalogs;
BEGIN
    IF NOT core.has_role('kpi.to-chuc-can-bo') OR kpi.me() IS NULL THEN
        RAISE EXCEPTION 'Chỉ tổ chức cán bộ lập và trình danh mục sản phẩm (khoản 2 Điều 13)' USING ERRCODE = 'insufficient_privilege';
    END IF;
    SELECT * INTO target FROM kpi.catalogs WHERE catalogs.id = personnel_catalog.catalog FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Không có danh mục số %', catalog USING ERRCODE = 'PT404';
    END IF;
    IF target.status <> 'draft' THEN
        RAISE EXCEPTION '% không còn là bản nháp nên không sửa được', target.name USING ERRCODE = 'PT409';
    END IF;
    RETURN target;
END
$$;

CREATE FUNCTION reviewed_catalog(catalog integer) RETURNS kpi.catalogs
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    target kpi.catalogs;
BEGIN
    IF NOT kpi.is_superior() THEN
        RAISE EXCEPTION 'Chỉ người đứng đầu cơ quan quản lý phê duyệt danh mục sản phẩm (khoản 2 Điều 13)' USING ERRCODE = 'insufficient_privilege';
    END IF;
    SELECT * INTO target FROM kpi.catalogs WHERE catalogs.id = reviewed_catalog.catalog FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Không có danh mục số %', catalog USING ERRCODE = 'PT404';
    END IF;
    IF target.status <> 'submitted' THEN
        RAISE EXCEPTION '% không ở trạng thái chờ phê duyệt', target.name USING ERRCODE = 'PT409';
    END IF;
    RETURN target;
END
$$;

CREATE FUNCTION publish_catalog(catalog integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    PERFORM core.publish('role:kpi.to-chuc-can-bo', jsonb_build_object('catalog', catalog));
    PERFORM kpi.publish_change(kpi.catalog_reviewers(), jsonb_build_object('catalog', catalog));
END
$$;

CREATE FUNCTION import_catalog(catalog integer, groups jsonb, products jsonb) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    target kpi.catalogs := kpi.personnel_catalog(catalog);
    imported integer;
BEGIN
    IF jsonb_typeof(groups) IS DISTINCT FROM 'array' OR jsonb_typeof(products) IS DISTINCT FROM 'array'
        OR jsonb_array_length(groups) = 0 OR jsonb_array_length(products) = 0 THEN
        RAISE EXCEPTION 'File không có sản phẩm nào để nhập';
    END IF;
    DELETE FROM kpi.products WHERE products.catalog_id = target.id;
    DELETE FROM kpi.complexity_groups WHERE complexity_groups.catalog_id = target.id;
    INSERT INTO kpi.complexity_groups (catalog_id, level, max_points, description)
    SELECT target.id, item.level, item.max_points, item.description
    FROM jsonb_to_recordset(groups) AS item (level smallint, max_points numeric, description text);
    INSERT INTO kpi.products (catalog_id, level, task, detail, output, points, is_standard, needs_file)
    SELECT target.id, (item.value ->> 'level')::smallint, item.value ->> 'task', item.value ->> 'detail', item.value ->> 'output',
        (item.value ->> 'points')::numeric, coalesce((item.value ->> 'is_standard')::boolean, false),
        coalesce((item.value ->> 'needs_file')::boolean, true)
    FROM jsonb_array_elements(products) WITH ORDINALITY AS item (value, position)
    ORDER BY item.position;
    GET DIAGNOSTICS imported = ROW_COUNT;
    PERFORM kpi.publish_catalog(target.id);
    RETURN imported;
END
$$;

CREATE FUNCTION choose_standard(product integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    owner_catalog integer := (SELECT products.catalog_id FROM kpi.products WHERE products.id = choose_standard.product);
    target kpi.catalogs;
BEGIN
    IF owner_catalog IS NULL THEN
        RAISE EXCEPTION 'Không có sản phẩm số %', product USING ERRCODE = 'PT404';
    END IF;
    target := kpi.personnel_catalog(owner_catalog);
    UPDATE kpi.products SET is_standard = false
    WHERE products.catalog_id = target.id AND products.is_standard AND products.id <> choose_standard.product;
    UPDATE kpi.products SET is_standard = true WHERE products.id = choose_standard.product;
    PERFORM kpi.publish_catalog(target.id);
END
$$;

CREATE FUNCTION submit_catalog(catalog integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    target kpi.catalogs := kpi.personnel_catalog(catalog);
    reviewer integer;
    review integer;
    total integer;
BEGIN
    IF cardinality(kpi.catalog_reviewers()) = 0 THEN
        RAISE EXCEPTION 'Chưa khai báo người đứng đầu cơ quan quản lý để phê duyệt danh mục';
    END IF;
    EXECUTE format('SET LOCAL kpi.catalog_review = %L', target.id);
    UPDATE kpi.catalogs SET status = 'submitted', submitted_by = kpi.me(), submitted_at = now()
    WHERE catalogs.id = target.id;
    SET LOCAL kpi.catalog_review = '';
    INSERT INTO kpi.catalog_reviews (catalog_id, action, acted_by) VALUES (target.id, 'submit', kpi.me())
    RETURNING catalog_reviews.id INTO review;
    SELECT count(*) INTO total FROM kpi.products WHERE products.catalog_id = target.id;
    FOREACH reviewer IN ARRAY kpi.catalog_reviewers() LOOP
        PERFORM kpi.send_notice(
            reviewer,
            'catalog:' || target.id || ':' || review,
            format('Danh mục sản phẩm năm %s chờ phê duyệt', target.year),
            kpi.catalog_link(target.id),
            true,
            format('%s gồm %s sản phẩm do %s trình.', target.name, total, kpi.name_of(kpi.me()))
        );
    END LOOP;
    PERFORM kpi.publish_catalog(target.id);
END
$$;

CREATE FUNCTION return_catalog(catalog integer, reason text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    target kpi.catalogs := kpi.reviewed_catalog(catalog);
    review integer;
BEGIN
    IF NOT kpi.long_enough(reason) THEN
        RAISE EXCEPTION 'Trả lại danh mục phải ghi lý do dài ít nhất % ký tự', (kpi.current_config()).min_reason_length;
    END IF;
    EXECUTE format('SET LOCAL kpi.catalog_review = %L', target.id);
    UPDATE kpi.catalogs SET status = 'draft' WHERE catalogs.id = target.id;
    SET LOCAL kpi.catalog_review = '';
    INSERT INTO kpi.catalog_reviews (catalog_id, action, reason, acted_by) VALUES (target.id, 'return', btrim(reason), kpi.me())
    RETURNING catalog_reviews.id INTO review;
    PERFORM kpi.send_notice(
        target.submitted_by,
        'catalog:' || target.id || ':' || review,
        format('Danh mục sản phẩm năm %s bị trả lại', target.year),
        kpi.catalog_link(target.id),
        true,
        format('%s trả lại %s. Lý do: %s', kpi.name_of(kpi.me()), target.name, btrim(reason))
    );
    PERFORM kpi.publish_catalog(target.id);
END
$$;

CREATE FUNCTION approve_catalog(catalog integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    target kpi.catalogs := kpi.reviewed_catalog(catalog);
    review integer;
BEGIN
    EXECUTE format('SET LOCAL kpi.catalog_review = %L', target.id);
    UPDATE kpi.catalogs SET status = 'approved', approved_by = core.uid(), approved_at = now()
    WHERE catalogs.id = target.id;
    SET LOCAL kpi.catalog_review = '';
    INSERT INTO kpi.catalog_reviews (catalog_id, action, acted_by) VALUES (target.id, 'approve', kpi.me())
    RETURNING catalog_reviews.id INTO review;
    PERFORM kpi.send_notice(
        target.submitted_by,
        'catalog:' || target.id || ':' || review,
        format('Danh mục sản phẩm năm %s đã được phê duyệt', target.year),
        kpi.catalog_link(target.id),
        false,
        format('%s phê duyệt %s. Từ nay công việc của năm %s được giao theo danh mục này.', kpi.name_of(kpi.me()), target.name, target.year)
    );
    PERFORM kpi.publish_catalog(target.id);
END
$$;

CREATE POLICY personnel_inserts ON catalogs FOR INSERT WITH CHECK ((SELECT core.has_role('kpi.to-chuc-can-bo')));
CREATE POLICY personnel_updates ON catalogs FOR UPDATE
    USING ((SELECT core.has_role('kpi.to-chuc-can-bo'))) WITH CHECK ((SELECT core.has_role('kpi.to-chuc-can-bo')));
CREATE POLICY personnel_deletes ON catalogs FOR DELETE USING ((SELECT core.has_role('kpi.to-chuc-can-bo')));
CREATE POLICY personnel_inserts ON complexity_groups FOR INSERT WITH CHECK ((SELECT core.has_role('kpi.to-chuc-can-bo')));
CREATE POLICY personnel_updates ON complexity_groups FOR UPDATE
    USING ((SELECT core.has_role('kpi.to-chuc-can-bo'))) WITH CHECK ((SELECT core.has_role('kpi.to-chuc-can-bo')));
CREATE POLICY personnel_deletes ON complexity_groups FOR DELETE USING ((SELECT core.has_role('kpi.to-chuc-can-bo')));
CREATE POLICY personnel_inserts ON products FOR INSERT WITH CHECK ((SELECT core.has_role('kpi.to-chuc-can-bo')));
CREATE POLICY personnel_updates ON products FOR UPDATE
    USING ((SELECT core.has_role('kpi.to-chuc-can-bo'))) WITH CHECK ((SELECT core.has_role('kpi.to-chuc-can-bo')));
CREATE POLICY personnel_deletes ON products FOR DELETE USING ((SELECT core.has_role('kpi.to-chuc-can-bo')));

ALTER TABLE catalog_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY everyone_reads ON catalog_reviews FOR SELECT USING (true);
CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON catalog_reviews FOR EACH ROW EXECUTE FUNCTION core.audit();

GRANT INSERT (year, name, standard_hours), UPDATE (name, standard_hours), DELETE ON catalogs TO kpi_user;
GRANT INSERT (catalog_id, level, max_points, description), UPDATE (max_points, description), DELETE ON complexity_groups TO kpi_user;
GRANT INSERT (catalog_id, level, task, detail, output, points, needs_file), UPDATE (level, task, detail, output, points, needs_file), DELETE
    ON products TO kpi_user;
GRANT SELECT ON catalog_reviews TO kpi_user;
GRANT EXECUTE ON FUNCTION import_catalog(integer, jsonb, jsonb), choose_standard(integer), submit_catalog(integer),
    return_catalog(integer, text), approve_catalog(integer) TO kpi_user;
