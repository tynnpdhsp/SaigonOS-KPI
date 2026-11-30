// SPDX-License-Identifier: Apache-2.0
import { App, Button, Form, Input, Radio } from "antd";
import { useState } from "react";
import { useDirectory } from "../../app/directory";
import type { WorkRequest } from "../../model/types";
import { rpc } from "../../services/api";
import { finishStep } from "../../services/workflow";
import { reasonRule } from "../../utils/rules";

interface Values {
  outcome: "accept" | "reject";
  reason?: string;
}

export function DecidePanel({ request, onDone }: { request: WorkRequest; onDone: () => void }) {
  const { config } = useDirectory();
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const outcome = Form.useWatch("outcome", form);
  const [busy, setBusy] = useState(false);

  async function decide(values: Values) {
    setBusy(true);
    try {
      await rpc("decide_request", {
        request: request.id,
        outcome: values.outcome,
        reason: values.reason?.trim() || null,
      });
      await finishStep(request.id, "decide", values.outcome);
      message.success(
        values.outcome === "accept" ? `Đã chấp nhận đề xuất số ${request.id}.` : `Đã từ chối đề xuất số ${request.id}.`,
      );
      onDone();
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Form form={form} layout="vertical" onFinish={decide} requiredMark={false}>
      <Form.Item name="outcome" label="Kết quả" rules={[{ required: true, message: "Hãy chọn kết quả" }]}>
        <Radio.Group optionType="button" buttonStyle="solid">
          <Radio.Button value="accept">Chấp nhận</Radio.Button>
          <Radio.Button value="reject">Từ chối</Radio.Button>
        </Radio.Group>
      </Form.Item>
      <Form.Item
        name="reason"
        label={outcome === "reject" ? "Lý do từ chối" : "Ghi chú (không bắt buộc)"}
        extra={
          outcome === "accept"
            ? "Công việc được tính là công việc đột xuất, ngoài tổng số công việc được giao."
            : undefined
        }
        rules={
          outcome === "reject"
            ? [reasonRule(config.min_reason_length, "Lý do từ chối")]
            : [{ max: 2000, message: "Ghi chú dài tối đa 2000 ký tự" }]
        }
      >
        <Input.TextArea rows={3} showCount={outcome === "reject"} />
      </Form.Item>
      <div className="form-actions">
        <Button type="primary" htmlType="submit" loading={busy}>
          Gửi kết quả
        </Button>
      </div>
    </Form>
  );
}
