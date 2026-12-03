// SPDX-License-Identifier: Apache-2.0
import { App, Button, DatePicker, Form, Input, Select } from "antd";
import type { Dayjs } from "dayjs";
import { useState } from "react";
import { type AnnualCase, allowedLevels } from "../../model/annual";
import { LEVEL_ORDER, RATING_LEVELS } from "../../model/status";
import type { LevelCode } from "../../model/types";
import { decideAnnual } from "../../services/annual";
import { printAnnualForm } from "../../services/documents";

interface Values {
  level: LevelCode;
  decision_number: string;
  decision_date: Dayjs;
  handling?: string;
}

export function RatePanel({ item, year, onDone }: { item: AnnualCase; year: number; onDone: () => void }) {
  const { message } = App.useApp();
  const [busy, setBusy] = useState<string>();
  const levels = allowedLevels(item.proposal) ?? LEVEL_ORDER;
  const full = { width: "100%" };

  async function decide(values: Values) {
    setBusy("Đang ghi quyết định");
    try {
      await decideAnnual(item.official.id, year, {
        level: values.level,
        decision_number: values.decision_number.trim(),
        decision_date: values.decision_date.format("YYYY-MM-DD"),
        handling: values.handling?.trim() || null,
      });
    } catch (error) {
      message.error((error as Error).message);
      setBusy(undefined);
      return;
    }
    setBusy("Đang in phiếu");
    try {
      await printAnnualForm(item.official.id, year);
      message.success(`Đã ghi quyết định và in phiếu Mẫu 02 của ${item.official.full_name}.`);
    } catch (error) {
      message.warning(`Đã ghi quyết định nhưng chưa in được phiếu: ${(error as Error).message}`);
    }
    setBusy(undefined);
    onDone();
  }

  return (
    <Form
      layout="vertical"
      onFinish={(values: Values) => void decide(values)}
      requiredMark={false}
      initialValues={{ level: item.dossier?.proposed_level ?? undefined }}
    >
      <Form.Item name="level" label="Mức xếp loại" rules={[{ required: true, message: "Hãy chọn mức xếp loại" }]}>
        <Select options={levels.map((value) => ({ value, label: RATING_LEVELS[value] }))} placeholder="Chọn mức" />
      </Form.Item>
      <div className="form-row two">
        <Form.Item
          name="decision_number"
          label="Số quyết định"
          rules={[
            { required: true, whitespace: true, message: "Hãy nhập số quyết định" },
            { max: 50, message: "Tối đa 50 ký tự" },
          ]}
        >
          <Input placeholder="Ví dụ 125/QĐ-SKHCN" />
        </Form.Item>
        <Form.Item name="decision_date" label="Ngày ký" rules={[{ required: true, message: "Hãy chọn ngày ký" }]}>
          <DatePicker format="DD/MM/YYYY" placeholder="Chọn ngày" style={full} />
        </Form.Item>
      </div>
      <Form.Item name="handling" label="Đề xuất phương án xử lý (nếu có)" rules={[{ max: 4000, message: "Tối đa 4000 ký tự" }]}>
        <Input.TextArea rows={2} />
      </Form.Item>
      <div className="form-actions">
        <Button type="primary" htmlType="submit" loading={busy !== undefined}>
          {busy ?? "Ghi quyết định"}
        </Button>
      </div>
    </Form>
  );
}
