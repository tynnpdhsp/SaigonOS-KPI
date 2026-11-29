-- SPDX-License-Identifier: Apache-2.0
CREATE TABLE config_versions (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    created_at timestamptz NOT NULL DEFAULT now(),
    created_by text,
    note text NOT NULL CHECK (note = btrim(note) AND length(note) BETWEEN 1 AND 500),
    general_max numeric(4, 1) NOT NULL DEFAULT 30,
    result_max numeric(4, 1) NOT NULL DEFAULT 70,
    deduction_rate numeric(4, 3) NOT NULL DEFAULT 0.25 CHECK (deduction_rate > 0 AND deduction_rate <= 1),
    excellent_from numeric(4, 1) NOT NULL DEFAULT 90,
    good_from numeric(4, 1) NOT NULL DEFAULT 70,
    pass_from numeric(4, 1) NOT NULL DEFAULT 50,
    excellent_cap numeric(4, 3) NOT NULL DEFAULT 0.20,
    excellent_cap_outstanding numeric(4, 3) NOT NULL DEFAULT 0.25,
    leader_reduced numeric(4, 3) NOT NULL DEFAULT 0.5 CHECK (leader_reduced > 0 AND leader_reduced < 1),
    min_months smallint NOT NULL DEFAULT 6 CHECK (min_months BETWEEN 1 AND 12),
    year_end_day smallint NOT NULL DEFAULT 15 CHECK (year_end_day BETWEEN 1 AND 31),
    appeal_days smallint NOT NULL DEFAULT 7 CHECK (appeal_days BETWEEN 1 AND 60),
    min_reason_length smallint NOT NULL DEFAULT 20 CHECK (min_reason_length BETWEEN 1 AND 1000),
    CHECK (general_max > 0 AND result_max > 0 AND general_max + result_max = 100),
    CHECK (pass_from > 0 AND good_from > pass_from AND excellent_from > good_from AND excellent_from <= 100),
    CHECK (excellent_cap > 0 AND excellent_cap_outstanding >= excellent_cap AND excellent_cap_outstanding <= 1)
);
CREATE TRIGGER append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON config_versions
    FOR EACH STATEMENT EXECUTE FUNCTION core.append_only();
ALTER TABLE config_versions ENABLE ALWAYS TRIGGER append_only;
INSERT INTO config_versions (note) VALUES ('Bộ cấu hình mặc định theo Nghị định 335/2025/NĐ-CP');

CREATE FUNCTION current_config() RETURNS kpi.config_versions
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN (SELECT config_versions FROM kpi.config_versions ORDER BY config_versions.id DESC LIMIT 1);

CREATE TABLE general_sections (
    code text PRIMARY KEY CHECK (code IN ('I', 'II', 'III')),
    title text NOT NULL
);

CREATE TABLE general_criteria (
    code text PRIMARY KEY CHECK (code ~ '^(I|II|III)\.[1-9]$'),
    section text NOT NULL REFERENCES general_sections (code),
    title text NOT NULL,
    max_points numeric(3, 1) NOT NULL CHECK (max_points > 0)
);

INSERT INTO general_sections (code, title) VALUES
    ('I', 'Phẩm chất chính trị, phẩm chất đạo đức, văn hóa thực thi công vụ và ý thức kỷ luật, kỷ cương trong thực thi công vụ'),
    ('II', 'Năng lực chuyên môn, nghiệp vụ theo yêu cầu của vị trí việc làm; khả năng đáp ứng yêu cầu thực thi nhiệm vụ được giao; tinh thần trách nhiệm trong thực thi công vụ; thái độ phục vụ người dân, doanh nghiệp và khả năng phối hợp với đồng nghiệp'),
    ('III', 'Năng lực đổi mới, sáng tạo, dám nghĩ, dám làm, dám chịu trách nhiệm vì lợi ích chung trong thực thi công vụ');

INSERT INTO general_criteria (code, section, title, max_points) VALUES
    ('I.1', 'I', 'Phẩm chất chính trị, phẩm chất đạo đức, văn hóa thực thi công vụ', 5),
    ('I.2', 'I', 'Ý thức kỷ luật, kỷ cương trong thực thi công vụ', 5),
    ('II.1', 'II', 'Năng lực chuyên môn, nghiệp vụ theo yêu cầu của vị trí việc làm', 2.5),
    ('II.2', 'II', 'Khả năng đáp ứng yêu cầu thực thi nhiệm vụ được giao thường xuyên, đột xuất', 2.5),
    ('II.3', 'II', 'Tinh thần trách nhiệm trong thực thi công vụ', 2.5),
    ('II.4', 'II', 'Thái độ phục vụ người dân, doanh nghiệp và khả năng phối hợp với đồng nghiệp', 2.5),
    ('III.1', 'III', 'Có sản phẩm, giải pháp đột phá, sáng tạo đem lại giá trị, hiệu quả thiết thực, tác động tích cực đến kết quả thực hiện nhiệm vụ của cơ quan, tổ chức, đơn vị', 2.5),
    ('III.2', 'III', 'Sẵn sàng tham gia thực hiện nhiệm vụ chính trị đặc biệt quan trọng, nhiệm vụ có tính chất đột xuất, phức tạp hoặc trong điều kiện khó khăn', 2.5),
    ('III.3', 'III', 'Có tinh thần chịu trách nhiệm trước kết quả công việc; chủ động nhận trách nhiệm khi có sai sót và có biện pháp khắc phục rõ ràng, cụ thể', 2.5),
    ('III.4', 'III', 'Chủ động đưa ra quyết định trong phạm vi thẩm quyền, không né tránh; có tinh thần tiên phong trong thực hiện những nhiệm vụ mới', 2.5);

CREATE TABLE calendar_days (
    day date PRIMARY KEY,
    kind text NOT NULL CHECK (kind IN ('holiday', 'workday')),
    name text NOT NULL CHECK (name = btrim(name) AND length(name) BETWEEN 1 AND 200),
    source text NOT NULL CHECK (source = btrim(source) AND length(source) BETWEEN 1 AND 300),
    CHECK ((kind = 'holiday') = (extract(isodow FROM day) < 6))
);

INSERT INTO calendar_days (day, kind, name, source) VALUES
    ('2026-01-01', 'holiday', 'Tết Dương lịch', 'Thông báo 12590/TB-BNV ngày 25/12/2025 của Bộ Nội vụ'),
    ('2026-01-02', 'holiday', 'Nghỉ hoán đổi dịp Tết Dương lịch', 'Thông báo 12590/TB-BNV ngày 25/12/2025 của Bộ Nội vụ'),
    ('2026-01-10', 'workday', 'Làm bù cho ngày 02/01/2026', 'Thông báo 12590/TB-BNV ngày 25/12/2025 của Bộ Nội vụ'),
    ('2026-02-16', 'holiday', 'Tết Âm lịch', 'Thông báo 9441/TB-BNV ngày 16/10/2025 của Bộ Nội vụ'),
    ('2026-02-17', 'holiday', 'Tết Âm lịch', 'Thông báo 9441/TB-BNV ngày 16/10/2025 của Bộ Nội vụ'),
    ('2026-02-18', 'holiday', 'Tết Âm lịch', 'Thông báo 9441/TB-BNV ngày 16/10/2025 của Bộ Nội vụ'),
    ('2026-02-19', 'holiday', 'Tết Âm lịch', 'Thông báo 9441/TB-BNV ngày 16/10/2025 của Bộ Nội vụ'),
    ('2026-02-20', 'holiday', 'Tết Âm lịch', 'Thông báo 9441/TB-BNV ngày 16/10/2025 của Bộ Nội vụ'),
    ('2026-04-27', 'holiday', 'Nghỉ bù Giỗ Tổ Hùng Vương', 'Công văn 3383/BNV-CVL của Bộ Nội vụ'),
    ('2026-04-30', 'holiday', 'Ngày Chiến thắng', 'Công văn 3383/BNV-CVL của Bộ Nội vụ'),
    ('2026-05-01', 'holiday', 'Ngày Quốc tế Lao động', 'Công văn 3383/BNV-CVL của Bộ Nội vụ'),
    ('2026-08-22', 'workday', 'Làm bù cho ngày 31/8/2026', 'Thông báo 9441/TB-BNV ngày 16/10/2025 của Bộ Nội vụ'),
    ('2026-08-31', 'holiday', 'Nghỉ hoán đổi dịp Quốc khánh', 'Thông báo 9441/TB-BNV ngày 16/10/2025 của Bộ Nội vụ'),
    ('2026-09-01', 'holiday', 'Quốc khánh', 'Thông báo 9441/TB-BNV ngày 16/10/2025 của Bộ Nội vụ'),
    ('2026-09-02', 'holiday', 'Quốc khánh', 'Thông báo 9441/TB-BNV ngày 16/10/2025 của Bộ Nội vụ'),
    ('2026-11-24', 'holiday', 'Ngày Văn hóa Việt Nam', 'Phương án nghỉ của Bộ Nội vụ được Phó Thủ tướng đồng ý, không hoán đổi ngày làm việc');

CREATE FUNCTION is_working_day(day date) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
RETURN coalesce(
    (SELECT calendar_days.kind = 'workday' FROM kpi.calendar_days WHERE calendar_days.day = is_working_day.day),
    extract(isodow FROM day) < 6
);

CREATE FUNCTION add_working_days(start date, days integer) RETURNS date
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    result date := start;
    counted integer := 0;
BEGIN
    IF days < 1 THEN
        RAISE EXCEPTION 'Số ngày làm việc phải lớn hơn 0';
    END IF;
    WHILE counted < days LOOP
        result := result + 1;
        IF kpi.is_working_day(result) THEN
            counted := counted + 1;
        END IF;
    END LOOP;
    RETURN result;
END
$$;

ALTER TABLE config_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE general_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE general_criteria ENABLE ROW LEVEL SECURITY;
ALTER TABLE calendar_days ENABLE ROW LEVEL SECURITY;
CREATE POLICY everyone_reads ON config_versions FOR SELECT USING (true);
CREATE POLICY everyone_reads ON general_sections FOR SELECT USING (true);
CREATE POLICY everyone_reads ON general_criteria FOR SELECT USING (true);
CREATE POLICY everyone_reads ON calendar_days FOR SELECT USING (true);

CREATE TRIGGER audit AFTER INSERT ON config_versions FOR EACH ROW EXECUTE FUNCTION core.audit();
CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON general_sections FOR EACH ROW EXECUTE FUNCTION core.audit();
CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON general_criteria FOR EACH ROW EXECUTE FUNCTION core.audit();
CREATE TRIGGER audit AFTER INSERT OR UPDATE OR DELETE ON calendar_days FOR EACH ROW EXECUTE FUNCTION core.audit();

GRANT SELECT ON config_versions, general_sections, general_criteria, calendar_days TO kpi_user;
GRANT EXECUTE ON FUNCTION current_config() TO kpi_user;
