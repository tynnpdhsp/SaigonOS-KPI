-- SPDX-License-Identifier: Apache-2.0
CREATE OR REPLACE FUNCTION check_annual_rating() RETURNS trigger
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
            RAISE EXCEPTION 'Nhóm vị trí việc làm này đã có % người hoàn thành xuất sắc nhiệm vụ, tối đa là % người theo tỷ lệ ở khoản 5 Điều 20',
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
