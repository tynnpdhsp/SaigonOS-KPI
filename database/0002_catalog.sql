-- SPDX-License-Identifier: Apache-2.0
CREATE TABLE catalogs (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    year integer NOT NULL CHECK (year BETWEEN 2000 AND 2100),
    name text NOT NULL CHECK (name = btrim(name) AND length(name) BETWEEN 1 AND 200),
    status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved')),
    standard_hours numeric(5, 1) CHECK (standard_hours > 0),
    approved_by text,
    approved_at timestamptz,
    CHECK ((status = 'approved') = (approved_at IS NOT NULL))
);
CREATE UNIQUE INDEX catalogs_one_approved ON catalogs (year) WHERE status = 'approved';

CREATE TABLE complexity_groups (
    catalog_id integer NOT NULL REFERENCES catalogs (id) ON DELETE CASCADE,
    level smallint NOT NULL CHECK (level BETWEEN 1 AND 5),
    max_points numeric(6, 1) NOT NULL CHECK (max_points > 0),
    description text CHECK (description = btrim(description) AND length(description) BETWEEN 1 AND 1000),
    PRIMARY KEY (catalog_id, level)
);

CREATE TABLE products (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    catalog_id integer NOT NULL,
    level smallint NOT NULL,
    task text NOT NULL CHECK (task = btrim(task) AND length(task) BETWEEN 1 AND 300),
    detail text CHECK (detail = btrim(detail) AND length(detail) BETWEEN 1 AND 1000),
    output text NOT NULL CHECK (output = btrim(output) AND length(output) BETWEEN 1 AND 200),
    points numeric(6, 1) NOT NULL CHECK (points > 0),
    is_standard boolean NOT NULL DEFAULT false,
    FOREIGN KEY (catalog_id, level) REFERENCES complexity_groups (catalog_id, level) ON DELETE CASCADE
);
CREATE INDEX products_catalog ON products (catalog_id, level);
CREATE UNIQUE INDEX products_one_standard ON products (catalog_id) WHERE is_standard;

CREATE FUNCTION coefficient(points numeric, standard numeric) RETURNS numeric
LANGUAGE sql IMMUTABLE STRICT
SET search_path = ''
RETURN round(points / standard, 1);

CREATE VIEW catalog_products WITH (security_invoker = true) AS
SELECT products.id,
    products.catalog_id,
    products.level,
    products.task,
    products.detail,
    products.output,
    products.points,
    products.is_standard,
    complexity_groups.max_points,
    kpi.coefficient(products.points, standard.points) AS coefficient
FROM kpi.products
JOIN kpi.complexity_groups USING (catalog_id, level)
LEFT JOIN kpi.products AS standard ON standard.catalog_id = products.catalog_id AND standard.is_standard;

CREATE FUNCTION catalog_status(catalog integer) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN (SELECT catalogs.status FROM kpi.catalogs WHERE catalogs.id = catalog_status.catalog);

CREATE FUNCTION guard_catalog() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    standards integer;
    smallest numeric;
BEGIN
    IF TG_OP <> 'INSERT' AND OLD.status = 'approved' THEN
        RAISE EXCEPTION 'Danh mục % đã được phê duyệt nên không sửa được. Hãy lập danh mục mới', OLD.id;
    END IF;
    IF TG_OP = 'INSERT' AND NEW.status = 'approved' THEN
        RAISE EXCEPTION 'Danh mục mới phải ở trạng thái nháp';
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.status = 'approved' THEN
        SELECT count(*) INTO standards FROM kpi.products WHERE products.catalog_id = NEW.id AND products.is_standard;
        IF standards <> 1 THEN
            RAISE EXCEPTION 'Danh mục phải có đúng một sản phẩm chuẩn trước khi phê duyệt';
        END IF;
        SELECT min(catalog_products.coefficient) INTO smallest
        FROM kpi.catalog_products WHERE catalog_products.catalog_id = NEW.id;
        IF smallest < 0.1 THEN
            RAISE EXCEPTION 'Có sản phẩm có hệ số quy đổi nhỏ hơn 0,1 sau khi làm tròn';
        END IF;
    END IF;
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END
$$;
CREATE TRIGGER guard_catalog BEFORE INSERT OR UPDATE OR DELETE ON catalogs
    FOR EACH ROW EXECUTE FUNCTION guard_catalog();

CREATE FUNCTION guard_catalog_content() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    limit_points numeric;
BEGIN
    IF (TG_OP <> 'INSERT' AND kpi.catalog_status(OLD.catalog_id) = 'approved')
        OR (TG_OP <> 'DELETE' AND kpi.catalog_status(NEW.catalog_id) = 'approved') THEN
        RAISE EXCEPTION 'Danh mục đã được phê duyệt nên không sửa được. Hãy lập danh mục mới';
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
CREATE TRIGGER guard_catalog_content BEFORE INSERT OR UPDATE OR DELETE ON complexity_groups
    FOR EACH ROW EXECUTE FUNCTION guard_catalog_content();
CREATE TRIGGER guard_catalog_content BEFORE INSERT OR UPDATE OR DELETE ON products
    FOR EACH ROW EXECUTE FUNCTION guard_catalog_content();

ALTER TABLE catalogs ENABLE ROW LEVEL SECURITY;
ALTER TABLE complexity_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
CREATE POLICY everyone_reads ON catalogs FOR SELECT USING (true);
CREATE POLICY everyone_reads ON complexity_groups FOR SELECT USING (true);
CREATE POLICY everyone_reads ON products FOR SELECT USING (true);

CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON catalogs FOR EACH ROW EXECUTE FUNCTION core.audit();
CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON complexity_groups FOR EACH ROW EXECUTE FUNCTION core.audit();
CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON products FOR EACH ROW EXECUTE FUNCTION core.audit();

GRANT SELECT ON catalogs, complexity_groups, products, catalog_products TO kpi_user;
GRANT EXECUTE ON FUNCTION coefficient(numeric, numeric) TO kpi_user;
