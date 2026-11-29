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

GRANT USAGE ON SCHEMA core TO authenticated, kpi;
GRANT EXECUTE ON FUNCTION core.audit(), core.append_only() TO kpi;

CREATE SCHEMA kpi AUTHORIZATION kpi;
GRANT USAGE ON SCHEMA kpi TO kpi_user, workflow;
ALTER DEFAULT PRIVILEGES FOR ROLE kpi REVOKE EXECUTE ON ROUTINES FROM PUBLIC;

REVOKE EXECUTE ON FUNCTION pg_catalog.set_config(text, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION pg_catalog.set_config(text, text, boolean) TO authenticator;
