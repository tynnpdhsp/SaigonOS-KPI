// SPDX-License-Identifier: Apache-2.0
import { App, DatePicker, Form, Input, Modal } from "antd";
import type { Dayjs } from "dayjs";
import { useState } from "react";
import type { AnnualCase } from "../../model/annual";
import { RATING_LEVELS } from "../../model/status";
import { decideAnnual } from "../../services/annual";
import { printAnnualForm } from "../../services/documents";

interface Values {
  decision_number: string;
  decision_date: Dayjs;
}

interface Props {
  open: boolean;
  people: AnnualCase[];
  year: number;
  onClose: () => void;
  onDone: () => void;
}

export function AnnualDecisionModal({ open, people, year, onClose, onDone }: Props) {
  const { message, modal } = App.useApp();
  const [form] = Form.useForm<Values>();
  const [busy, setBusy] = useState<string>();

  async function decide(values: Values) {
    const failed: string[] = [];
    const decided: AnnualCase[] = [];
    for (const [index, item] of people.entries()) {
      setBusy(`Đang ghi quyết định ${index + 1}/${people.length}`);
      try {
        await decideAnnual(item.official.id, year, {
          level: item.dossier!.proposed_level!,
          decision_number: values.decision_number.trim(),
          decision_date: values.decision_date.format("YYYY-MM-DD"),
        });
        decided.push(item);
      } catch (error) {
        failed.push(`${item.official.full_name}: ${(error as Error).message}`);
      }
    }
    for (const [index, item] of decided.entries()) {
      setBusy(`Đang in phiếu Mẫu 02 ${index + 1}/${decided.length}`);
      try {
        await printAnnualForm(item.official.id, year);
      } catch (error) {
        failed.push(`${item.official.full_name}: đã ghi quyết định nhưng chưa in được phiếu, ${(error as Error).message}`);
      }
    }
    setBusy(undefined);
    if (failed.length) {
      modal.warning({
        title: `Đã ghi quyết định cho ${decided.length}/${people.length} người`,
        content: (
          <ul className="dash-list">
            {failed.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ),
      });
    } else {
      message.success(`Đã ghi quyết định và in phiếu Mẫu 02 cho ${decided.length} người.`);
    }
    form.resetFields();
    onDone();
  }

  return (
    <Modal
      title={`Quyết định xếp loại chất lượng năm ${year} theo đề xuất`}
      open={open}
      width={640}
      okText={busy ?? "Ghi quyết định"}
      cancelText="Đóng"
      confirmLoading={busy !== undefined}
      onOk={() => form.submit()}
      onCancel={onClose}
    >
      <Form form={form} layout="vertical" onFinish={(values) => void decide(values)} requiredMark={false}>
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
            <DatePicker format="DD/MM/YYYY" placeholder="Chọn ngày" style={{ width: "100%" }} />
          </Form.Item>
        </div>
      </Form>
      <div className="form-label">Mức theo đề xuất của tổ chức cán bộ</div>
      <ul className="dash-list decision-list">
        {people.map((item) => (
          <li key={item.official.id}>
            {item.official.full_name}: {RATING_LEVELS[item.dossier!.proposed_level!].toLowerCase()}
          </li>
        ))}
      </ul>
      <p className="muted">Sau khi ghi, ứng dụng in phiếu Mẫu 02 của từng người và báo kết quả cho họ.</p>
    </Modal>
  );
}
