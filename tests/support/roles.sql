-- SPDX-License-Identifier: Apache-2.0
DO $$
DECLARE
    wanted text;
BEGIN
    FOREACH wanted IN ARRAY ARRAY['anon', 'authenticated', 'authenticator', 'workflow', 'kpi', 'kpi_user'] LOOP
        IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = wanted) THEN
            EXECUTE format('CREATE ROLE %I NOLOGIN NOBYPASSRLS', wanted);
        END IF;
    END LOOP;
END
$$;

GRANT authenticated TO kpi_user WITH INHERIT TRUE, SET FALSE;
GRANT kpi_user TO authenticator WITH INHERIT FALSE, SET TRUE;
GRANT kpi_user TO kpi WITH INHERIT TRUE, SET FALSE;

DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'lake') THEN
        CREATE ROLE lake NOLOGIN BYPASSRLS;
    END IF;
END
$$;
