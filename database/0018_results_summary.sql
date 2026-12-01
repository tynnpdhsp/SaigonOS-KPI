-- SPDX-License-Identifier: Apache-2.0
CREATE FUNCTION results_summary(year integer)
RETURNS TABLE (official_id integer, part text, number integer, average numeric, months integer, expected integer)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
    WITH closed AS (
        SELECT period_results.official_id, periods.kind, periods.number, period_results.total
        FROM kpi.period_results
        JOIN kpi.periods ON periods.id = period_results.period_id
        WHERE periods.year = results_summary.year
            AND periods.status = 'closed'
            AND period_results.total IS NOT NULL
            AND period_results.official_id = ANY ((SELECT kpi.visible_officials())::integer[])
    ),
    parts (kind, part, number, first_number, last_number) AS (
        SELECT 'month', 'month', month, month, month FROM generate_series(1, 12) AS month
        UNION ALL
        SELECT 'month', 'quarter', quarter, 3 * quarter - 2, 3 * quarter FROM generate_series(1, 4) AS quarter
        UNION ALL
        SELECT 'month', 'half', half, 6 * half - 5, 6 * half FROM generate_series(1, 2) AS half
        UNION ALL
        SELECT 'month', 'year', 1, 1, 12
        UNION ALL
        SELECT 'quarter', 'quarter', quarter, quarter, quarter FROM generate_series(1, 4) AS quarter
        UNION ALL
        SELECT 'quarter', 'half', half, 2 * half - 1, 2 * half FROM generate_series(1, 2) AS half
        UNION ALL
        SELECT 'quarter', 'year', 1, 1, 4
    )
    SELECT closed.official_id, parts.part, parts.number, avg(closed.total), count(*)::integer,
        parts.last_number - parts.first_number + 1
    FROM closed
    JOIN parts ON parts.kind = closed.kind AND closed.number BETWEEN parts.first_number AND parts.last_number
    GROUP BY closed.official_id, parts.part, parts.number, parts.first_number, parts.last_number
    ORDER BY closed.official_id, parts.part, parts.number
$$;

GRANT EXECUTE ON FUNCTION results_summary(integer) TO kpi_user;
