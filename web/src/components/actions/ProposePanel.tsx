// SPDX-License-Identifier: Apache-2.0
import { App, Button, Form, Input, Select } from "antd";
import { useState } from "react";
import { type AnnualCase, allowedLevels } from "../../model/annual";
import { LEVEL_ORDER, RATING_LEVELS } from "../../model/status";
import type { LevelCode } from "../../model/types";
import { saveDossier } from "../../services/annual";

interface Values {
  level: LevelCode;
  note?: string;
}

export function ProposePanel({ item, year, onDone }: { item: AnnualCase; year: number; onDone: () => void }) {
  const { message } = App.useApp();
  const [busy, setBusy] = useState(false);
  const levels = allowedLevels(item.proposal) ?? LEVEL_ORDER;

  async function save(values: Values) {
    setBusy(true);
    try {
      await saveDossier(item, year, { proposed_level: values.level, proposal_note: values.note?.trim() || null });
      message.success(`Đã lưu đề xuất cho ${item.official.full_name}.`);
      onDone();
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Form
      layout="vertical"
      onFinish={(values: Values) => void save(values)}
      requiredMark={false}
      initialValues={{ level: item.dossier?.proposed_level ?? item.proposal?.proposed_level ?? undefined, note: item.dossier?.proposal_note ?? "" }}
    >
      <Form.Item
        name="level"
        label="Mức đề xuất"
        rules={[{ required: true, message: "Hãy chọn mức đề xuất" }]}
        extra={
          levels.length === 2
            ? "Đủ điểm hoàn thành xuất sắc nên được đề xuất xuất sắc hoặc tốt (Điều 20)."
            : "Mức đề xuất phải là mức tương ứng với điểm (Điều 20)."
        }
      >
        <Select options={levels.map((value) => ({ value, label: RATING_LEVELS[value] }))} placeholder="Chọn mức" />
      </Form.Item>
      <Form.Item name="note" label="Ghi chú cho người quyết định (không bắt buộc)" rules={[{ max: 4000, message: "Tối đa 4000 ký tự" }]}>
        <Input.TextArea rows={3} />
      </Form.Item>
      <div className="form-actions">
        <Button type="primary" htmlType="submit" loading={busy}>
          {item.dossier?.proposed_at ? "Lưu đề xuất" : "Đề xuất"}
        </Button>
      </div>
    </Form>
  );
}
