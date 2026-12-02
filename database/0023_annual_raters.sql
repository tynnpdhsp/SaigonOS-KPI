-- SPDX-License-Identifier: Apache-2.0
CREATE FUNCTION rater_of(official integer) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN (
    WITH RECURSIVE chain (id, parent_id) AS (
        SELECT units.id, units.parent_id
        FROM kpi.officials JOIN kpi.units ON units.id = officials.unit_id
        WHERE officials.id = rater_of.official
        UNION ALL
        SELECT parent.id, parent.parent_id FROM kpi.units AS parent JOIN chain ON parent.id = chain.parent_id
    )
    SELECT CASE WHEN head.id = rater_of.official THEN kpi.evaluator_of(head.id) ELSE head.id END
    FROM chain
    JOIN kpi.officials AS head ON head.unit_id = chain.id AND head.role = 'head' AND head.ended_on IS NULL
    WHERE chain.parent_id IS NULL
);

CREATE FUNCTION can_rate(official integer) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN kpi.me() IS NOT NULL
    AND kpi.rater_of(official) = kpi.me()
    AND (core.has_role('kpi.lanh-dao') OR core.has_role('kpi.cap-tren'));

DROP POLICY leader_decides ON annual_ratings;
CREATE POLICY rater_decides ON annual_ratings FOR INSERT WITH CHECK (kpi.can_rate(official_id));

GRANT EXECUTE ON FUNCTION can_rate(integer) TO kpi_user;
