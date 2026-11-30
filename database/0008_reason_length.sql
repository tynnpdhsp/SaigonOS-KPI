-- SPDX-License-Identifier: Apache-2.0
INSERT INTO config_versions (
    note, general_max, result_max, deduction_rate, excellent_from, good_from, pass_from, excellent_cap,
    excellent_cap_outstanding, leader_reduced, min_months, year_end_day, appeal_days, min_reason_length
)
SELECT 'Lý do của các thao tác cần giải trình dài ít nhất 50 ký tự',
    current.general_max, current.result_max, current.deduction_rate, current.excellent_from, current.good_from,
    current.pass_from, current.excellent_cap, current.excellent_cap_outstanding, current.leader_reduced,
    current.min_months, current.year_end_day, current.appeal_days, 50
FROM current_config() AS current;
