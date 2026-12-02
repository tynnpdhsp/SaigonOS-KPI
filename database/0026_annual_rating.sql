-- SPDX-License-Identifier: Apache-2.0
CREATE FUNCTION level_name(level text) RETURNS text
LANGUAGE sql IMMUTABLE
SET search_path = ''
RETURN CASE level
    WHEN 'excellent' THEN 'Hoàn thành xuất sắc nhiệm vụ'
    WHEN 'good' THEN 'Hoàn thành tốt nhiệm vụ'
    WHEN 'pass' THEN 'Hoàn thành nhiệm vụ'
    WHEN 'fail' THEN 'Không hoàn thành nhiệm vụ'
END;

CREATE FUNCTION needs_party_opinion(official integer) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN coalesce((
    SELECT units.parent_id IS NULL AND officials.role IN ('head', 'deputy')
    FROM kpi.officials JOIN kpi.units ON units.id = officials.unit_id
    WHERE officials.id = needs_party_opinion.official
), false);

CREATE TYPE annual_standing AS (
    official_id integer,
    agency_id integer,
    peer_group text,
    periods integer,
    months integer,
    average numeric,
    eligible boolean,
    forced_fail boolean,
    raw_level text,
    proposed_level text,
    capped boolean,
    tied boolean,
    limited_by_org boolean,
    allowed integer
);

CREATE FUNCTION rating_of(official integer, year integer) RETURNS kpi.annual_standing
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    standing kpi.annual_standing;
BEGIN
    SELECT * INTO standing FROM kpi.annual_levels(rating_of.year) AS levels WHERE levels.official_id = rating_of.official;
    RETURN standing;
END
$$;

CREATE FUNCTION allowed_level(standing kpi.annual_standing, level text) RETURNS boolean
LANGUAGE sql IMMUTABLE
SET search_path = ''
RETURN (standing).eligible
    AND (level = (standing).raw_level OR ((standing).raw_level = 'excellent' AND level = 'good'));

CREATE FUNCTION level_error(standing kpi.annual_standing) RETURNS text
LANGUAGE sql IMMUTABLE SECURITY DEFINER
SET search_path = ''
RETURN CASE
    WHEN standing IS NULL OR (standing).official_id IS NULL THEN 'Công chức này không thuộc diện xếp loại của cơ quan'
    WHEN NOT (standing).eligible THEN format(
        'Công chức mới có %s tháng có kết quả trong năm, chưa đủ 06 tháng nên không xếp loại (khoản 1 Điều 11)',
        (standing).months
    )
    WHEN (standing).raw_level = 'excellent' THEN format(
        'Với điểm trung bình %s, mức xếp loại chỉ được là %s hoặc %s (Điều 20)',
        kpi.points_text((standing).average), kpi.level_name('excellent'), kpi.level_name('good')
    )
    ELSE format(
        'Với điểm trung bình %s và các trường hợp ở khoản 4, khoản 6 Điều 20, mức xếp loại phải là %s',
        kpi.points_text((standing).average), kpi.level_name((standing).raw_level)
    )
END;

CREATE TABLE annual_forms (
    official_id integer NOT NULL REFERENCES officials (id),
    year integer NOT NULL CHECK (year BETWEEN 2000 AND 2100),
    self_level text NOT NULL CHECK (self_level IN ('excellent', 'good', 'pass', 'fail')),
    submitted_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (official_id, year)
);

CREATE TABLE annual_dossiers (
    official_id integer NOT NULL REFERENCES officials (id),
    year integer NOT NULL CHECK (year BETWEEN 2000 AND 2100),
    minutes_file uuid,
    party_file uuid,
    proposed_level text CHECK (proposed_level IN ('excellent', 'good', 'pass', 'fail')),
    proposal_note text CHECK (length(proposal_note) <= 4000),
    proposed_by integer REFERENCES officials (id),
    proposed_at timestamptz,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (official_id, year),
    CHECK ((proposed_level IS NULL) = (proposed_at IS NULL))
);

CREATE FUNCTION decided(official integer, year integer) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN EXISTS (
    SELECT FROM kpi.annual_ratings WHERE annual_ratings.official_id = decided.official AND annual_ratings.year = decided.year
);

CREATE FUNCTION prepare_annual_form() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    standing kpi.annual_standing;
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Phiếu xếp loại đã lập thì không xóa được';
    END IF;
    IF TG_OP = 'UPDATE' AND (NEW.official_id, NEW.year) IS DISTINCT FROM (OLD.official_id, OLD.year) THEN
        RAISE EXCEPTION 'Không đổi được người và năm của phiếu xếp loại';
    END IF;
    IF kpi.decided(NEW.official_id, NEW.year) OR EXISTS (
        SELECT FROM kpi.annual_dossiers
        WHERE annual_dossiers.official_id = NEW.official_id AND annual_dossiers.year = NEW.year
            AND annual_dossiers.proposed_at IS NOT NULL
    ) THEN
        RAISE EXCEPTION 'Tổ chức cán bộ đã đề xuất mức xếp loại năm % nên phiếu không sửa được nữa', NEW.year;
    END IF;
    standing := kpi.rating_of(NEW.official_id, NEW.year);
    IF standing.official_id IS NULL OR NOT standing.eligible THEN
        RAISE EXCEPTION '%', kpi.level_error(standing);
    END IF;
    IF NOT kpi.by_flow() THEN
        NEW.submitted_at := now();
    END IF;
    RETURN NEW;
END
$$;
CREATE TRIGGER prepare_annual_form BEFORE INSERT OR UPDATE OR DELETE ON annual_forms
    FOR EACH ROW EXECUTE FUNCTION prepare_annual_form();

CREATE FUNCTION check_dossier_file(file uuid, label text) RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    stored record;
BEGIN
    SELECT files.name, files.owner, files.status INTO stored FROM core.files WHERE files.id = file;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Không tìm thấy file % đã chọn', label;
    ELSIF stored.owner IS DISTINCT FROM core.uid() THEN
        RAISE EXCEPTION 'File % không do bạn tải lên nên không đưa vào hồ sơ được', stored.name;
    ELSIF stored.status = 'infected' THEN
        RAISE EXCEPTION 'File % có mã độc nên không đưa vào hồ sơ được', stored.name;
    ELSIF stored.status <> 'clean' THEN
        RAISE EXCEPTION 'File % chưa quét mã độc xong', stored.name;
    END IF;
END
$$;

CREATE FUNCTION prepare_annual_dossier() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    standing kpi.annual_standing;
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Hồ sơ xếp loại đã lập thì không xóa được';
    END IF;
    IF TG_OP = 'UPDATE' AND (NEW.official_id, NEW.year) IS DISTINCT FROM (OLD.official_id, OLD.year) THEN
        RAISE EXCEPTION 'Không đổi được người và năm của hồ sơ xếp loại';
    END IF;
    IF NOT kpi.by_flow() AND NOT core.has_role('kpi.to-chuc-can-bo') THEN
        RAISE EXCEPTION 'Chỉ tổ chức cán bộ lập hồ sơ và đề xuất mức xếp loại năm' USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF kpi.decided(NEW.official_id, NEW.year) THEN
        RAISE EXCEPTION 'Đã có quyết định xếp loại năm % nên hồ sơ không sửa được nữa', NEW.year;
    END IF;
    IF kpi.me() IS NOT NULL AND kpi.me() = NEW.official_id THEN
        RAISE EXCEPTION 'Không tự lập hồ sơ và đề xuất mức xếp loại của mình';
    END IF;
    standing := kpi.rating_of(NEW.official_id, NEW.year);
    IF standing.official_id IS NULL THEN
        RAISE EXCEPTION '%', kpi.level_error(standing);
    END IF;
    IF NOT kpi.by_flow() THEN
        IF NEW.minutes_file IS NOT NULL AND NEW.minutes_file IS DISTINCT FROM (CASE WHEN TG_OP = 'UPDATE' THEN OLD.minutes_file END) THEN
            PERFORM kpi.check_dossier_file(NEW.minutes_file, 'biên bản họp');
        END IF;
        IF NEW.party_file IS NOT NULL AND NEW.party_file IS DISTINCT FROM (CASE WHEN TG_OP = 'UPDATE' THEN OLD.party_file END) THEN
            PERFORM kpi.check_dossier_file(NEW.party_file, 'ý kiến của cấp ủy');
        END IF;
        NEW.updated_at := now();
    END IF;
    IF NEW.proposed_level IS NULL THEN
        NEW.proposed_by := NULL;
        NEW.proposed_at := NULL;
        RETURN NEW;
    END IF;
    IF NEW.minutes_file IS NULL THEN
        RAISE EXCEPTION 'Phải tải lên biên bản họp nhận xét, đánh giá trước khi đề xuất mức xếp loại (điểm b khoản 1, khoản 2 Điều 21)';
    END IF;
    IF NEW.party_file IS NULL AND kpi.needs_party_opinion(NEW.official_id) THEN
        RAISE EXCEPTION 'Người đứng đầu và cấp phó của người đứng đầu cơ quan cần ý kiến của cấp ủy trước khi đề xuất (điểm c khoản 1, khoản 2 Điều 21)';
    END IF;
    IF NOT kpi.allowed_level(standing, NEW.proposed_level) THEN
        RAISE EXCEPTION '%', kpi.level_error(standing);
    END IF;
    IF NOT kpi.by_flow() AND (TG_OP = 'INSERT' OR (NEW.proposed_level, NEW.proposal_note) IS DISTINCT FROM (OLD.proposed_level, OLD.proposal_note)
        OR OLD.proposed_at IS NULL) THEN
        NEW.proposed_by := kpi.me();
        NEW.proposed_at := now();
    END IF;
    RETURN NEW;
END
$$;
CREATE TRIGGER prepare_annual_dossier BEFORE INSERT OR UPDATE OR DELETE ON annual_dossiers
    FOR EACH ROW EXECUTE FUNCTION prepare_annual_dossier();

CREATE FUNCTION check_annual_rating() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    standing kpi.annual_standing := kpi.rating_of(NEW.official_id, NEW.year);
    dossier kpi.annual_dossiers;
    seen integer;
    others integer;
BEGIN
    IF NOT kpi.by_flow() AND kpi.me() IS NOT NULL AND NOT kpi.can_rate(NEW.official_id) THEN
        RAISE EXCEPTION 'Chỉ % quyết định xếp loại của công chức này (khoản 2 Điều 10)',
            coalesce(kpi.name_of(kpi.rater_of(NEW.official_id)), 'người có thẩm quyền') USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF NEW.appeal_id IS NULL AND kpi.decided(NEW.official_id, NEW.year) THEN
        RAISE EXCEPTION 'Đã có quyết định xếp loại năm %. Quyết định mới chỉ thay quyết định cũ khi giải quyết kiến nghị', NEW.year;
    END IF;
    IF standing.official_id IS NULL OR NOT kpi.allowed_level(standing, NEW.level) THEN
        RAISE EXCEPTION '%', kpi.level_error(standing);
    END IF;
    IF NEW.appeal_id IS NULL THEN
        SELECT * INTO dossier FROM kpi.annual_dossiers
        WHERE annual_dossiers.official_id = NEW.official_id AND annual_dossiers.year = NEW.year;
        IF dossier.proposed_at IS NULL THEN
            RAISE EXCEPTION 'Tổ chức cán bộ chưa tổng hợp hồ sơ và đề xuất mức xếp loại (điểm d khoản 1, khoản 2 Điều 21)';
        END IF;
        IF NOT kpi.by_flow() THEN
            SELECT count(*) INTO seen FROM core.files WHERE files.id IN (dossier.minutes_file, dossier.party_file);
            IF seen < num_nonnulls(dossier.minutes_file, dossier.party_file) THEN
                RAISE EXCEPTION 'Bạn chưa mở được file trong hồ sơ xếp loại. Tổ chức cán bộ cần chia sẻ file cho bạn';
            END IF;
        END IF;
    END IF;
    IF NEW.level = 'excellent' THEN
        SELECT count(*) INTO others
        FROM kpi.annual_levels(NEW.year) AS levels
        JOIN LATERAL (
            SELECT annual_ratings.level FROM kpi.annual_ratings
            WHERE annual_ratings.official_id = levels.official_id AND annual_ratings.year = NEW.year
            ORDER BY annual_ratings.version DESC
            LIMIT 1
        ) AS latest ON true
        WHERE levels.agency_id = standing.agency_id AND levels.peer_group = standing.peer_group
            AND levels.official_id <> NEW.official_id AND latest.level = 'excellent';
        IF others + 1 > standing.allowed THEN
            RAISE EXCEPTION 'Nhóm vị trí việc làm này đã có % người xếp loại xuất sắc, trần là % người (khoản 5 Điều 20)',
                others, standing.allowed;
        END IF;
    END IF;
    NEW.average := standing.average;
    NEW.months := standing.months;
    NEW.self_level := (
        SELECT annual_forms.self_level FROM kpi.annual_forms
        WHERE annual_forms.official_id = NEW.official_id AND annual_forms.year = NEW.year
    );
    RETURN NEW;
END
$$;
CREATE TRIGGER validate_annual_rating BEFORE INSERT ON annual_ratings
    FOR EACH ROW EXECUTE FUNCTION check_annual_rating();

CREATE FUNCTION announce_annual_rating() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NEW.appeal_id IS NULL THEN
        PERFORM kpi.send_notice(
            NEW.official_id,
            'annual:' || NEW.year || ':' || NEW.version,
            format('Đã có quyết định xếp loại chất lượng năm %s', NEW.year),
            '/apps/kpi/annual/' || NEW.year,
            false,
            format(
                'Mức xếp loại chất lượng năm %s của bạn là %s, theo Quyết định số %s ngày %s.',
                NEW.year, kpi.level_name(NEW.level), NEW.decision_number, kpi.day_text(NEW.decision_date)
            )
        );
    END IF;
    PERFORM kpi.publish_change(ARRAY[NEW.official_id, NEW.decided_by], jsonb_build_object('annual', NEW.year));
    RETURN NULL;
END
$$;
CREATE TRIGGER announce_annual_rating AFTER INSERT ON annual_ratings
    FOR EACH ROW EXECUTE FUNCTION announce_annual_rating();

CREATE FUNCTION published_ratings(year integer)
RETURNS TABLE (official_id integer, full_name text, title text, unit_name text, level text, decision_number text, decision_date date)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
    WITH caller AS MATERIALIZED (SELECT kpi.me() AS id)
    SELECT latest.official_id, officials.full_name, officials.title, units.name, latest.level, latest.decision_number,
        latest.decision_date
    FROM caller,
        (
            SELECT DISTINCT ON (annual_ratings.official_id) annual_ratings.official_id, annual_ratings.level,
                annual_ratings.decision_number, annual_ratings.decision_date
            FROM kpi.annual_ratings
            WHERE annual_ratings.year = published_ratings.year
            ORDER BY annual_ratings.official_id, annual_ratings.version DESC
        ) AS latest
    JOIN kpi.officials ON officials.id = latest.official_id
    JOIN kpi.units ON units.id = officials.unit_id
    WHERE caller.id IS NOT NULL
    ORDER BY units.name, officials.full_name
$$;

ALTER TABLE annual_forms ENABLE ROW LEVEL SECURITY;
ALTER TABLE annual_dossiers ENABLE ROW LEVEL SECURITY;
CREATE POLICY viewer_reads ON annual_forms FOR SELECT USING (official_id = ANY ((SELECT kpi.visible_officials())::integer[]));
CREATE POLICY self_writes ON annual_forms FOR INSERT WITH CHECK (official_id = kpi.me());
CREATE POLICY self_updates ON annual_forms FOR UPDATE USING (official_id = kpi.me()) WITH CHECK (official_id = kpi.me());
CREATE POLICY viewer_reads ON annual_dossiers FOR SELECT USING (official_id = ANY ((SELECT kpi.visible_officials())::integer[]));
CREATE POLICY personnel_writes ON annual_dossiers FOR INSERT WITH CHECK (core.has_role('kpi.to-chuc-can-bo'));
CREATE POLICY personnel_updates ON annual_dossiers FOR UPDATE
    USING (core.has_role('kpi.to-chuc-can-bo')) WITH CHECK (core.has_role('kpi.to-chuc-can-bo'));

CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON annual_forms FOR EACH ROW EXECUTE FUNCTION core.audit();
CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON annual_dossiers FOR EACH ROW EXECUTE FUNCTION core.audit();

GRANT SELECT, INSERT, UPDATE ON annual_forms, annual_dossiers TO kpi_user;
GRANT EXECUTE ON FUNCTION published_ratings(integer) TO kpi_user;
