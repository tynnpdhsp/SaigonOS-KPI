-- SPDX-License-Identifier: Apache-2.0
ALTER TABLE units ADD COLUMN place text CHECK (place = btrim(place) AND length(place) BETWEEN 1 AND 100);

CREATE FUNCTION agency_of(unit integer) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN (
    WITH RECURSIVE chain (id, parent_id) AS (
        SELECT units.id, units.parent_id FROM kpi.units WHERE units.id = agency_of.unit
        UNION ALL
        SELECT units.id, units.parent_id FROM kpi.units JOIN chain ON units.id = chain.parent_id
    )
    SELECT chain.id FROM chain WHERE chain.parent_id IS NULL
);

CREATE TABLE result_documents (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    kind text NOT NULL CHECK (kind IN ('monthly', 'annual')),
    official_id integer NOT NULL REFERENCES officials (id),
    period_id integer REFERENCES periods (id),
    year integer CHECK (year BETWEEN 2000 AND 2100),
    version smallint NOT NULL CHECK (version >= 1),
    file_id uuid NOT NULL UNIQUE,
    sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
    created_by integer REFERENCES officials (id),
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK ((kind = 'monthly') = (period_id IS NOT NULL)),
    CHECK ((kind = 'annual') = (year IS NOT NULL)),
    FOREIGN KEY (period_id, official_id) REFERENCES period_results (period_id, official_id),
    FOREIGN KEY (official_id, year, version) REFERENCES annual_ratings (official_id, year, version)
);
CREATE UNIQUE INDEX result_documents_monthly ON result_documents (period_id, official_id, version) WHERE kind = 'monthly';
CREATE UNIQUE INDEX result_documents_annual ON result_documents (official_id, year, version) WHERE kind = 'annual';
CREATE TRIGGER append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON result_documents
    FOR EACH STATEMENT EXECUTE FUNCTION core.append_only();
ALTER TABLE result_documents ENABLE ALWAYS TRIGGER append_only;

CREATE FUNCTION document_header(official integer) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN (
    SELECT jsonb_build_object(
        'agency', agency.name,
        'parent', managing.name,
        'place', agency.place,
        'official', jsonb_build_object('full_name', officials.full_name, 'title', officials.title, 'unit', units.name)
    )
    FROM kpi.officials
    JOIN kpi.units ON units.id = officials.unit_id
    JOIN kpi.units AS agency ON agency.id = kpi.agency_of(officials.unit_id)
    LEFT JOIN kpi.units AS managing ON managing.id = agency.managed_by
    WHERE officials.id = document_header.official
);

CREATE FUNCTION user_ids(officials integer[]) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN (
    SELECT coalesce(jsonb_agg(DISTINCT person.user_id), '[]')
    FROM kpi.officials AS person
    WHERE person.id = ANY (user_ids.officials) AND person.user_id IS NOT NULL
);

CREATE FUNCTION monthly_document(period integer, official integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    term kpi.periods;
    result record;
    form kpi.monthly_forms;
    revision kpi.result_revisions;
BEGIN
    IF NOT monthly_document.official = ANY ((SELECT kpi.visible_officials())::integer[]) THEN
        RAISE EXCEPTION 'Không có phiếu tháng của công chức số %', official USING ERRCODE = 'PT404';
    END IF;
    SELECT * INTO term FROM kpi.periods WHERE periods.id = monthly_document.period;
    SELECT current_results.total, current_results.general_points, current_results.result_points, current_results.version,
        current_results.revision_id
    INTO result
    FROM kpi.current_results
    WHERE current_results.period_id = monthly_document.period AND current_results.official_id = monthly_document.official;
    IF result.total IS NULL THEN
        RAISE EXCEPTION 'Kỳ này chưa có kết quả đã khóa của công chức số %', official USING ERRCODE = 'PT404';
    END IF;
    SELECT * INTO form FROM kpi.monthly_forms
    WHERE monthly_forms.period_id = monthly_document.period AND monthly_forms.official_id = monthly_document.official;
    SELECT * INTO revision FROM kpi.result_revisions WHERE result_revisions.id = result.revision_id;
    RETURN kpi.document_header(official) || jsonb_build_object(
        'version', result.version,
        'period', jsonb_build_object('kind', term.kind, 'number', term.number, 'year', term.year),
        'sections', (
            SELECT jsonb_agg(jsonb_build_object('code', sections.code, 'title', sections.title, 'items', items.list) ORDER BY sections.code)
            FROM kpi.general_sections AS sections
            CROSS JOIN LATERAL (
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'code', split_part(criteria.code, '.', 2),
                        'title', criteria.title,
                        'max', criteria.max_points,
                        'self', scores.self_score,
                        'confirmed', scores.confirmed_score,
                        'reason', scores.adjust_reason
                    )
                    ORDER BY split_part(criteria.code, '.', 2)::integer
                ) AS list
                FROM kpi.general_criteria AS criteria
                LEFT JOIN kpi.general_scores AS scores
                    ON scores.criterion = criteria.code
                    AND scores.period_id = monthly_document.period
                    AND scores.official_id = monthly_document.official
                WHERE criteria.section = sections.code
            ) AS items
        ),
        'general_points', result.general_points,
        'result_points', result.result_points,
        'total', result.total,
        'strengths', form.strengths,
        'weaknesses', form.weaknesses,
        'comment', form.reviewer_comment,
        'submitted_at', form.submitted_at,
        'confirmed_at', form.confirmed_at,
        'evaluator', kpi.name_of(form.confirmed_by),
        'share_with', kpi.user_ids(ARRAY[official, form.confirmed_by, revision.decided_by]),
        'revision', CASE WHEN revision.id IS NOT NULL THEN jsonb_build_object(
            'appeal', revision.appeal_id,
            'reason', revision.reason,
            'decided_at', revision.decided_at,
            'decided_by', kpi.name_of(revision.decided_by)
        ) END
    );
END
$$;

CREATE FUNCTION annual_document(official integer, year integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    rating kpi.annual_ratings;
    form kpi.annual_forms;
BEGIN
    IF NOT annual_document.official = ANY ((SELECT kpi.visible_officials())::integer[]) THEN
        RAISE EXCEPTION 'Không có phiếu xếp loại của công chức số %', official USING ERRCODE = 'PT404';
    END IF;
    SELECT * INTO rating FROM kpi.annual_ratings
    WHERE annual_ratings.official_id = annual_document.official AND annual_ratings.year = annual_document.year
    ORDER BY annual_ratings.version DESC
    LIMIT 1;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Chưa có quyết định xếp loại năm % của công chức số %', year, official USING ERRCODE = 'PT404';
    END IF;
    SELECT * INTO form FROM kpi.annual_forms
    WHERE annual_forms.official_id = annual_document.official AND annual_forms.year = annual_document.year;
    RETURN kpi.document_header(official) || jsonb_build_object(
        'version', rating.version,
        'year', rating.year,
        'periods', coalesce((
            SELECT jsonb_agg(
                jsonb_build_object(
                    'kind', periods.kind,
                    'number', periods.number,
                    'total', results.total,
                    'version', results.version,
                    'absence', absences.reason
                )
                ORDER BY periods.kind, periods.number
            )
            FROM kpi.periods
            LEFT JOIN kpi.current_results AS results
                ON results.period_id = periods.id AND results.official_id = annual_document.official
            LEFT JOIN kpi.absences
                ON absences.official_id = annual_document.official AND absences.year = periods.year
                AND absences.month = periods.number AND periods.kind = 'month'
            WHERE periods.year = annual_document.year AND periods.status = 'closed'
        ), '[]'),
        'average', rating.average,
        'months', rating.months,
        'self_level', form.self_level,
        'self_at', form.submitted_at,
        'level', rating.level,
        'handling', rating.handling,
        'decision_number', rating.decision_number,
        'decision_date', rating.decision_date,
        'rater', kpi.name_of(rating.decided_by),
        'share_with', kpi.user_ids(ARRAY[official, rating.decided_by]),
        'appeal', rating.appeal_id
    );
END
$$;

CREATE FUNCTION document_file(file uuid) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    stored record;
BEGIN
    SELECT files.owner, files.type, files.status, files.sha256 INTO stored FROM core.files WHERE files.id = document_file.file;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Không tìm thấy file PDF của phiếu';
    ELSIF stored.owner IS DISTINCT FROM core.uid() THEN
        RAISE EXCEPTION 'File không do bạn tải lên nên không ghi làm phiếu được';
    ELSIF stored.type <> 'application/pdf' THEN
        RAISE EXCEPTION 'Phiếu phải là file PDF';
    ELSIF stored.status <> 'clean' OR stored.sha256 IS NULL THEN
        RAISE EXCEPTION 'File PDF của phiếu chưa quét mã độc xong';
    END IF;
    RETURN stored.sha256;
END
$$;

CREATE FUNCTION record_monthly_document(period integer, official integer, result_version integer, file uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    standing record;
    created integer;
BEGIN
    SELECT current_results.total, current_results.version, result_revisions.decided_by INTO standing
    FROM kpi.current_results
    LEFT JOIN kpi.result_revisions ON result_revisions.id = current_results.revision_id
    WHERE current_results.period_id = record_monthly_document.period
        AND current_results.official_id = record_monthly_document.official;
    IF standing.total IS NULL THEN
        RAISE EXCEPTION 'Kỳ này chưa có kết quả đã khóa của công chức số %', official USING ERRCODE = 'PT404';
    END IF;
    IF NOT core.has_role('kpi.to-chuc-can-bo') AND (standing.decided_by IS NULL OR standing.decided_by IS DISTINCT FROM kpi.me()) THEN
        RAISE EXCEPTION 'Chỉ tổ chức cán bộ hoặc người giải quyết kiến nghị in phiếu tháng' USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF result_version IS DISTINCT FROM standing.version THEN
        RAISE EXCEPTION 'Kết quả hiện hành là phiên bản %, phiếu phải in theo phiên bản này', standing.version USING ERRCODE = 'PT409';
    END IF;
    IF EXISTS (
        SELECT FROM kpi.result_documents
        WHERE result_documents.kind = 'monthly' AND result_documents.period_id = record_monthly_document.period
            AND result_documents.official_id = record_monthly_document.official AND result_documents.version = standing.version
    ) THEN
        RAISE EXCEPTION 'Phiếu của phiên bản % đã được in', standing.version USING ERRCODE = 'PT409';
    END IF;
    INSERT INTO kpi.result_documents (kind, official_id, period_id, version, file_id, sha256, created_by)
    VALUES ('monthly', official, period, standing.version, file, kpi.document_file(file), kpi.me())
    RETURNING result_documents.id INTO created;
    PERFORM kpi.publish_change(ARRAY[official], jsonb_build_object('document', created));
    PERFORM core.publish('role:kpi.to-chuc-can-bo', jsonb_build_object('document', created));
    RETURN created;
END
$$;

CREATE FUNCTION record_annual_document(official integer, year integer, rating_version integer, file uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    latest kpi.annual_ratings;
    created integer;
BEGIN
    SELECT * INTO latest FROM kpi.annual_ratings
    WHERE annual_ratings.official_id = record_annual_document.official AND annual_ratings.year = record_annual_document.year
    ORDER BY annual_ratings.version DESC
    LIMIT 1;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Chưa có quyết định xếp loại năm % của công chức số %', year, official USING ERRCODE = 'PT404';
    END IF;
    IF NOT core.has_role('kpi.to-chuc-can-bo') AND latest.decided_by IS DISTINCT FROM kpi.me() THEN
        RAISE EXCEPTION 'Chỉ người quyết định xếp loại hoặc tổ chức cán bộ in phiếu xếp loại' USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF rating_version IS DISTINCT FROM latest.version THEN
        RAISE EXCEPTION 'Quyết định hiện hành là phiên bản %, phiếu phải in theo phiên bản này', latest.version USING ERRCODE = 'PT409';
    END IF;
    IF EXISTS (
        SELECT FROM kpi.result_documents
        WHERE result_documents.kind = 'annual' AND result_documents.official_id = record_annual_document.official
            AND result_documents.year = record_annual_document.year AND result_documents.version = latest.version
    ) THEN
        RAISE EXCEPTION 'Phiếu của phiên bản % đã được in', latest.version USING ERRCODE = 'PT409';
    END IF;
    INSERT INTO kpi.result_documents (kind, official_id, year, version, file_id, sha256, created_by)
    VALUES ('annual', official, year, latest.version, file, kpi.document_file(file), kpi.me())
    RETURNING result_documents.id INTO created;
    PERFORM kpi.publish_change(ARRAY[official, latest.decided_by], jsonb_build_object('document', created));
    RETURN created;
END
$$;

CREATE FUNCTION missing_documents(period integer) RETURNS TABLE (official_id integer, version integer)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT results.official_id, results.version
    FROM kpi.current_results AS results
    WHERE results.period_id = missing_documents.period
        AND results.total IS NOT NULL
        AND (SELECT core.has_role('kpi.to-chuc-can-bo'))
        AND NOT EXISTS (
            SELECT FROM kpi.result_documents AS documents
            WHERE documents.kind = 'monthly' AND documents.period_id = results.period_id
                AND documents.official_id = results.official_id AND documents.version = results.version
        )
    ORDER BY results.official_id
$$;

ALTER TABLE result_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY viewer_reads ON result_documents FOR SELECT USING (official_id = ANY ((SELECT kpi.visible_officials())::integer[]));
CREATE TRIGGER audit AFTER INSERT ON result_documents FOR EACH ROW EXECUTE FUNCTION core.audit();

GRANT SELECT ON result_documents TO kpi_user;
GRANT EXECUTE ON FUNCTION monthly_document(integer, integer), annual_document(integer, integer),
    record_monthly_document(integer, integer, integer, uuid), record_annual_document(integer, integer, integer, uuid),
    missing_documents(integer) TO kpi_user;
