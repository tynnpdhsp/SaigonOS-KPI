-- SPDX-License-Identifier: Apache-2.0
CREATE TABLE agent_settings (
    id boolean PRIMARY KEY DEFAULT true CHECK (id),
    enabled boolean NOT NULL DEFAULT true,
    model text NOT NULL DEFAULT 'deepseek/deepseek-v4.1-flash-1017'
        CHECK (length(model) <= 100 AND model ~ '^[a-z0-9][a-z0-9._-]*/[a-z0-9][a-z0-9._-]*(:[a-z0-9-]+)?$' AND model !~ ':free$'),
    updated_by integer REFERENCES officials (id),
    updated_at timestamptz
);
INSERT INTO agent_settings DEFAULT VALUES;

CREATE TABLE agent_calls (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    called_at timestamptz NOT NULL DEFAULT now(),
    caller_id integer NOT NULL REFERENCES officials (id),
    feature text NOT NULL CHECK (feature IN ('assistant', 'catalog')),
    model text NOT NULL CHECK (length(model) BETWEEN 1 AND 100),
    provider text CHECK (length(provider) <= 100),
    prompt_tokens integer CHECK (prompt_tokens >= 0),
    completion_tokens integer CHECK (completion_tokens >= 0),
    cost numeric(12, 6) CHECK (cost >= 0),
    duration_ms integer NOT NULL CHECK (duration_ms >= 0),
    tools text[] NOT NULL DEFAULT '{}' CHECK (cardinality(tools) <= 20),
    status text NOT NULL CHECK (status IN ('ok', 'error')),
    error text CHECK (length(error) <= 500),
    CHECK ((status = 'error') = (error IS NOT NULL))
);
CREATE INDEX agent_calls_time ON agent_calls (called_at DESC);
CREATE TRIGGER append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON agent_calls
    FOR EACH STATEMENT EXECUTE FUNCTION core.append_only();
ALTER TABLE agent_calls ENABLE ALWAYS TRIGGER append_only;

CREATE TABLE agent_proposals (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    catalog_id integer NOT NULL REFERENCES catalogs (id) ON DELETE CASCADE,
    created_by integer NOT NULL REFERENCES officials (id),
    created_at timestamptz NOT NULL DEFAULT now(),
    model text NOT NULL CHECK (length(model) BETWEEN 1 AND 100),
    source_rows integer NOT NULL CHECK (source_rows BETWEEN 1 AND 2000),
    content jsonb NOT NULL CHECK (jsonb_typeof(content) = 'object'),
    applied_by integer REFERENCES officials (id),
    applied_at timestamptz,
    CHECK ((applied_at IS NULL) = (applied_by IS NULL))
);
CREATE INDEX agent_proposals_catalog ON agent_proposals (catalog_id, id);

CREATE FUNCTION is_overseer() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN core.has_role('kpi.to-chuc-can-bo') OR core.has_role('kpi.lanh-dao');

CREATE FUNCTION set_agent(enabled boolean, model text) RETURNS kpi.agent_settings
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    chosen text := coalesce(btrim(set_agent.model), (SELECT agent_settings.model FROM kpi.agent_settings));
    result kpi.agent_settings;
BEGIN
    IF NOT kpi.is_overseer() OR kpi.me() IS NULL THEN
        RAISE EXCEPTION 'Chỉ tổ chức cán bộ và lãnh đạo bật, tắt agent hoặc đổi model' USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF chosen ~ ':free$' THEN
        RAISE EXCEPTION 'Không dùng model miễn phí có đuôi :free, vì nhà cung cấp có thể lưu dữ liệu để huấn luyện';
    END IF;
    IF length(chosen) > 100 OR chosen !~ '^[a-z0-9][a-z0-9._-]*/[a-z0-9][a-z0-9._-]*(:[a-z0-9-]+)?$' THEN
        RAISE EXCEPTION 'Tên model phải có dạng nhà phát triển/tên model, ví dụ deepseek/deepseek-v4.1-flash-1017';
    END IF;
    UPDATE kpi.agent_settings
    SET enabled = coalesce(set_agent.enabled, agent_settings.enabled), model = chosen, updated_by = kpi.me(), updated_at = now()
    RETURNING * INTO result;
    RETURN result;
END
$$;

CREATE FUNCTION record_agent_call(feature text, model text, provider text, prompt_tokens integer, completion_tokens integer,
    cost numeric, duration_ms integer, tools text[], status text, error text) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    caller integer := kpi.me();
    recorded bigint;
BEGIN
    IF caller IS NULL THEN
        RAISE EXCEPTION 'Chỉ công chức có trong danh sách của cơ quan mới dùng được agent' USING ERRCODE = 'insufficient_privilege';
    END IF;
    INSERT INTO kpi.agent_calls (caller_id, feature, model, provider, prompt_tokens, completion_tokens, cost, duration_ms, tools, status, error)
    VALUES (caller, record_agent_call.feature, left(record_agent_call.model, 100), left(record_agent_call.provider, 100),
        record_agent_call.prompt_tokens, record_agent_call.completion_tokens, record_agent_call.cost, record_agent_call.duration_ms,
        coalesce(record_agent_call.tools, '{}'), record_agent_call.status, left(record_agent_call.error, 500))
    RETURNING agent_calls.id INTO recorded;
    RETURN recorded;
END
$$;

CREATE FUNCTION save_catalog_proposal(catalog integer, model text, source_rows integer, content jsonb) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    target kpi.catalogs := kpi.personnel_catalog(catalog);
    group_count integer;
    problem text;
    saved integer;
BEGIN
    IF jsonb_typeof(content -> 'groups') IS DISTINCT FROM 'array' OR jsonb_typeof(content -> 'products') IS DISTINCT FROM 'array'
        OR jsonb_array_length(content -> 'products') = 0 THEN
        RAISE EXCEPTION 'Đề xuất phải có danh sách nhóm và ít nhất một sản phẩm';
    END IF;
    group_count := jsonb_array_length(content -> 'groups');
    IF group_count NOT BETWEEN 1 AND 5
        OR (SELECT count(DISTINCT item.level) FROM jsonb_to_recordset(content -> 'groups') AS item (level smallint, max_points numeric)
            WHERE item.level BETWEEN 1 AND 5 AND item.max_points > 0) <> group_count THEN
        RAISE EXCEPTION 'Đề xuất phải có từ 1 đến 5 nhóm khác nhau, mỗi nhóm có khung điểm lớn hơn 0';
    END IF;
    SELECT format('Sản phẩm "%s" không thuộc nhóm nào của đề xuất hoặc vượt khung điểm của nhóm', product.task) INTO problem
    FROM jsonb_to_recordset(content -> 'products') AS product (task text, level smallint, points numeric)
    LEFT JOIN jsonb_to_recordset(content -> 'groups') AS grp (level smallint, max_points numeric) ON grp.level = product.level
    WHERE grp.level IS NULL OR product.points IS NULL OR product.points <= 0 OR product.points > grp.max_points
    LIMIT 1;
    IF problem IS NOT NULL THEN
        RAISE EXCEPTION '%', problem;
    END IF;
    IF (SELECT count(*) FROM jsonb_to_recordset(content -> 'products') AS product (is_standard boolean) WHERE product.is_standard) <> 1 THEN
        RAISE EXCEPTION 'Đề xuất phải có đúng một sản phẩm chuẩn';
    END IF;
    INSERT INTO kpi.agent_proposals (catalog_id, created_by, model, source_rows, content)
    VALUES (target.id, kpi.me(), save_catalog_proposal.model, save_catalog_proposal.source_rows, save_catalog_proposal.content)
    RETURNING agent_proposals.id INTO saved;
    RETURN saved;
END
$$;

CREATE FUNCTION apply_catalog_proposal(proposal integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    chosen kpi.agent_proposals;
    imported integer;
BEGIN
    SELECT * INTO chosen FROM kpi.agent_proposals WHERE agent_proposals.id = apply_catalog_proposal.proposal FOR UPDATE;
    IF NOT FOUND OR NOT core.has_role('kpi.to-chuc-can-bo') THEN
        RAISE EXCEPTION 'Không có đề xuất số %', proposal USING ERRCODE = 'PT404';
    END IF;
    IF chosen.applied_at IS NOT NULL THEN
        RAISE EXCEPTION 'Đề xuất số % đã được đưa vào danh mục nháp', proposal USING ERRCODE = 'PT409';
    END IF;
    imported := kpi.import_catalog(
        chosen.catalog_id,
        (SELECT jsonb_agg(jsonb_build_object('level', grp.level, 'max_points', grp.max_points, 'description', nullif(btrim(grp.description), ''))
            ORDER BY grp.level)
         FROM jsonb_to_recordset(chosen.content -> 'groups') AS grp (level smallint, max_points numeric, description text)),
        (SELECT jsonb_agg(jsonb_build_object('level', (item.value ->> 'level')::smallint, 'task', item.value ->> 'task',
                'detail', nullif(btrim(item.value ->> 'detail'), ''), 'output', item.value ->> 'output',
                'points', (item.value ->> 'points')::numeric, 'is_standard', coalesce((item.value ->> 'is_standard')::boolean, false),
                'needs_file', true)
            ORDER BY (item.value ->> 'level')::smallint, item.position)
         FROM jsonb_array_elements(chosen.content -> 'products') WITH ORDINALITY AS item (value, position))
    );
    UPDATE kpi.agent_proposals SET applied_by = kpi.me(), applied_at = now() WHERE agent_proposals.id = chosen.id;
    RETURN imported;
END
$$;

ALTER TABLE agent_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_proposals ENABLE ROW LEVEL SECURITY;
CREATE POLICY everyone_reads ON agent_settings FOR SELECT USING (true);
CREATE POLICY own_or_overseer ON agent_calls FOR SELECT USING (caller_id = (SELECT kpi.me()) OR (SELECT kpi.is_overseer()));
CREATE POLICY personnel_reads ON agent_proposals FOR SELECT USING ((SELECT core.has_role('kpi.to-chuc-can-bo')));

CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON agent_settings FOR EACH ROW EXECUTE FUNCTION core.audit();
CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON agent_calls FOR EACH ROW EXECUTE FUNCTION core.audit();
CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON agent_proposals FOR EACH ROW EXECUTE FUNCTION core.audit();

GRANT SELECT ON agent_settings, agent_calls, agent_proposals TO kpi_user;
GRANT EXECUTE ON FUNCTION is_overseer(), set_agent(boolean, text), record_agent_call(text, text, text, integer, integer, numeric, integer, text[], text, text),
    save_catalog_proposal(integer, text, integer, jsonb), apply_catalog_proposal(integer) TO kpi_user;
