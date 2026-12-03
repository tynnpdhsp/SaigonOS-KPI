-- SPDX-License-Identifier: Apache-2.0
CREATE SCHEMA core;

CREATE TABLE core.audit_log (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor text,
    db_role text NOT NULL,
    table_schema text NOT NULL,
    table_name text NOT NULL,
    operation text NOT NULL,
    old_row jsonb,
    new_row jsonb
);

CREATE FUNCTION core.claims() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN nullif(pg_catalog.current_setting('request.jwt.claims', true), '')::jsonb;

CREATE FUNCTION core.uid() RETURNS text
LANGUAGE sql STABLE
RETURN core.claims() ->> 'sub';

CREATE FUNCTION core.has_role(role text) RETURNS boolean
LANGUAGE sql STABLE
RETURN coalesce(core.claims() -> 'realm_access' -> 'roles' ? role, false);

CREATE FUNCTION core.unit() RETURNS text
LANGUAGE sql STABLE
RETURN core.claims() ->> 'unit';

CREATE FUNCTION core.audit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    INSERT INTO core.audit_log (actor, db_role, table_schema, table_name, operation, old_row, new_row)
    VALUES (
        core.uid(),
        coalesce(nullif(pg_catalog.current_setting('role'), 'none'), session_user),
        TG_TABLE_SCHEMA,
        TG_TABLE_NAME,
        TG_OP,
        CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END,
        CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END
    );
    RETURN NULL;
END
$$;

CREATE FUNCTION core.append_only() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'Bảng %.% chỉ cho phép thêm dòng, không cho phép %', TG_TABLE_SCHEMA, TG_TABLE_NAME, TG_OP;
END
$$;

CREATE TABLE core.files (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner text NOT NULL DEFAULT core.uid(),
    name text NOT NULL,
    type text NOT NULL,
    size bigint NOT NULL,
    sha256 text CHECK (sha256 ~ '^[0-9a-f]{64}$'),
    status text NOT NULL DEFAULT 'pending_upload' CHECK (status IN ('pending_upload', 'pending_scan', 'clean', 'infected')),
    malware text,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE core.file_shares (
    file_id uuid NOT NULL REFERENCES core.files (id) ON DELETE CASCADE,
    kind text NOT NULL CHECK (kind IN ('user', 'role')),
    target text NOT NULL,
    PRIMARY KEY (file_id, kind, target)
);

CREATE FUNCTION core.shared_files() RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN (
    SELECT coalesce(pg_catalog.array_agg(DISTINCT file_shares.file_id), '{}')
    FROM core.file_shares, (SELECT core.claims() AS claims) AS caller
    WHERE (file_shares.kind = 'user' AND file_shares.target = caller.claims ->> 'sub')
        OR (file_shares.kind = 'role' AND (caller.claims -> 'realm_access' -> 'roles') ? file_shares.target)
);

ALTER TABLE core.files ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.file_shares ENABLE ROW LEVEL SECURITY;
CREATE POLICY owner_reads ON core.files FOR SELECT TO authenticated USING (owner = (SELECT core.uid()));
CREATE POLICY shared_reads ON core.files FOR SELECT TO authenticated USING (id = ANY ((SELECT core.shared_files())::uuid[]));

CREATE TABLE core.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    app text,
    recipient text NOT NULL,
    dedup_key text NOT NULL,
    title text NOT NULL,
    body text,
    link text,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT notifications_dedup UNIQUE NULLS NOT DISTINCT (app, recipient, dedup_key)
);

CREATE TABLE core.deliveries (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    app text,
    channel text NOT NULL CHECK (channel IN ('telegram', 'email')),
    dedup_key text NOT NULL,
    address text,
    title text NOT NULL,
    body text,
    link text,
    CONSTRAINT deliveries_dedup UNIQUE NULLS NOT DISTINCT (app, channel, address, dedup_key)
);

CREATE TABLE core.outbox (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    channel text NOT NULL,
    data jsonb NOT NULL
);

CREATE FUNCTION core.check_message(dedup_key text, title text, body text, link text) RETURNS void
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF dedup_key IS NULL OR length(dedup_key) NOT BETWEEN 1 AND 255 THEN
        RAISE EXCEPTION 'Khóa chống trùng không hợp lệ' USING ERRCODE = 'invalid_parameter_value';
    END IF;
    IF title IS NULL OR btrim(title) = '' OR title ~ '[[:cntrl:]]' OR length(title) > 200 THEN
        RAISE EXCEPTION 'Tiêu đề không hợp lệ' USING ERRCODE = 'invalid_parameter_value';
    END IF;
    IF length(body) > 2000 THEN
        RAISE EXCEPTION 'Nội dung dài quá 2000 ký tự' USING ERRCODE = 'invalid_parameter_value';
    END IF;
    IF link !~ '^/([^/\\]|$)' OR link ~ '[[:cntrl:]]' OR length(link) > 1000 THEN
        RAISE EXCEPTION 'Đường dẫn % không hợp lệ', quote_literal(link) USING ERRCODE = 'invalid_parameter_value';
    END IF;
END
$$;

CREATE FUNCTION core.publish(channel text, data jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF channel IS NULL OR channel !~ '^(public:kpi\.|role:kpi\.|user:kpi\.)[A-Za-z0-9_.-]+$' THEN
        RAISE EXCEPTION 'Ứng dụng kpi không gửi được tin vào kênh %', quote_literal(channel) USING ERRCODE = 'insufficient_privilege';
    END IF;
    INSERT INTO core.outbox (channel, data) VALUES (channel, data);
    RETURN gen_random_uuid();
END
$$;

CREATE FUNCTION core.notify(
    recipient text,
    dedup_key text,
    title text,
    body text DEFAULT NULL,
    link text DEFAULT NULL,
    telegram boolean DEFAULT false
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    created core.notifications;
BEGIN
    IF recipient IS NULL OR recipient !~ '^[A-Za-z0-9_.-]{1,249}$' THEN
        RAISE EXCEPTION 'Người nhận % không hợp lệ', coalesce(quote_literal(recipient), 'NULL') USING ERRCODE = 'invalid_parameter_value';
    END IF;
    PERFORM core.check_message(dedup_key, title, body, link);
    INSERT INTO core.notifications AS n (app, recipient, dedup_key, title, body, link)
    VALUES ('kpi', recipient, dedup_key, title, body, link)
    ON CONFLICT ON CONSTRAINT notifications_dedup DO NOTHING
    RETURNING n.* INTO created;
    IF NOT FOUND THEN
        RETURN (SELECT n.id FROM core.notifications AS n WHERE n.app = 'kpi' AND n.recipient = notify.recipient AND n.dedup_key = notify.dedup_key);
    END IF;
    PERFORM core.publish('user:kpi.' || recipient, jsonb_build_object('notification', jsonb_build_object('id', created.id, 'title', title)));
    IF telegram THEN
        INSERT INTO core.deliveries (app, channel, dedup_key, title, body, link)
        VALUES ('kpi', 'telegram', dedup_key, title, body, link)
        ON CONFLICT ON CONSTRAINT deliveries_dedup DO NOTHING;
    END IF;
    RETURN created.id;
END
$$;

CREATE FUNCTION core.send_email(
    address text,
    dedup_key text,
    title text,
    body text DEFAULT NULL,
    link text DEFAULT NULL
) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    created bigint;
BEGIN
    IF address IS NULL OR length(address) > 254 OR address !~ '^[^@[:space:]]+@[A-Za-z0-9.-]+$' THEN
        RAISE EXCEPTION 'Địa chỉ email % không hợp lệ', coalesce(quote_literal(address), 'NULL') USING ERRCODE = 'invalid_parameter_value';
    END IF;
    PERFORM core.check_message(dedup_key, title, body, link);
    INSERT INTO core.deliveries AS d (app, channel, dedup_key, address, title, body, link)
    VALUES ('kpi', 'email', dedup_key, address, title, body, link)
    ON CONFLICT ON CONSTRAINT deliveries_dedup DO NOTHING
    RETURNING d.id INTO created;
    RETURN created;
END
$$;

GRANT USAGE ON SCHEMA core TO authenticated, kpi, workflow;
GRANT EXECUTE ON FUNCTION core.audit(), core.append_only() TO kpi;
GRANT SELECT ON core.files TO authenticated;
REVOKE EXECUTE ON FUNCTION core.shared_files(), core.check_message(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.shared_files() TO authenticated;
REVOKE EXECUTE ON FUNCTION core.publish(text, jsonb), core.notify(text, text, text, text, text, boolean),
    core.send_email(text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.publish(text, jsonb), core.notify(text, text, text, text, text, boolean),
    core.send_email(text, text, text, text, text) TO kpi, kpi_user, workflow;

CREATE SCHEMA kpi AUTHORIZATION kpi;
GRANT USAGE ON SCHEMA kpi TO kpi_user, workflow;
ALTER DEFAULT PRIVILEGES FOR ROLE kpi REVOKE EXECUTE ON ROUTINES FROM PUBLIC;

REVOKE EXECUTE ON FUNCTION pg_catalog.set_config(text, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION pg_catalog.set_config(text, text, boolean) TO authenticator;
