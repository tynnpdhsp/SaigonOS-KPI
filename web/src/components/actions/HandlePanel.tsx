// SPDX-License-Identifier: Apache-2.0
import { App, Button, Form, Input, Radio, Select } from "antd";
import { useState } from "react";
import { useDirectory } from "../../app/directory";
import { evaluableBy } from "../../app/people";
import type { Assignment, WorkAction } from "../../model/types";
import { rpc } from "../../services/api";
import { finishStep } from "../../services/workflow";
import { reasonRule } from "../../utils/rules";
import { Strip } from "../Strip";

interface Values {
  outcome: "transfer" | "keep";
  new_official?: number;
  reason?: string;
}

export function HandlePanel({
  task,
  unable,
  onDone,
}: {
  task: Assignment;
  unable: WorkAction | undefined;
  onDone: () => void;
}) {
  const { config, me, officials, units } = useDirectory();
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const outcome = Form.useWatch("outcome", form);
  const [busy, setBusy] = useState(false);
  const people = evaluableBy(me, officials, units).filter((person) => person.id !== task.official_id);

  async function handle(values: Values) {
    setBusy(true);
    try {
      await rpc("handle_unable", {
        task: task.id,
        outcome: values.outcome,
        reason: values.reason?.trim() || null,
        new_official: values.outcome === "transfer" ? values.new_official : null,
      });
      await finishStep(task.id, "handle", values.outcome);
      message.success(
        values.outcome === "transfer"
          ? `Đã chuyển công việc số ${task.id}.`
          : `Công việc số ${task.id} tiếp tục do người cũ thực hiện.`,
      );
      onDone();
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Strip tone="warn">
        <strong>Người được giao báo không làm được.</strong>
        {unable?.reason && <div>Lý do: {unable.reason}</div>}
      </Strip>
      <Form form={form} layout="vertical" onFinish={handle} requiredMark={false}>
        <Form.Item name="outcome" label="Cách xử lý" rules={[{ required: true, message: "Hãy chọn cách xử lý" }]}>
          <Radio.Group optionType="button" buttonStyle="solid">
            <Radio.Button value="transfer">Chuyển cho người khác</Radio.Button>
            <Radio.Button value="keep">Giữ người làm</Radio.Button>
          </Radio.Group>
        </Form.Item>
        {outcome === "transfer" && (
          <Form.Item
            name="new_official"
            label="Người nhận công việc"
            extra="Công việc vẫn tính vào tổng số công việc được giao của người cũ. Người nhận được tính là công việc nhận thêm."
            rules={[{ required: true, message: "Hãy chọn người nhận công việc" }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              options={people.map((person) => ({ value: person.id, label: `${person.full_name}, ${person.title}` }))}
              style={{ width: "100%" }}
            />
          </Form.Item>
        )}
        <Form.Item
          name="reason"
          label={outcome === "keep" ? "Lý do giữ người làm" : "Ghi chú (không bắt buộc)"}
          rules={
            outcome === "keep"
              ? [reasonRule(config.min_reason_length, "Lý do")]
              : [{ max: 2000, message: "Ghi chú dài tối đa 2000 ký tự" }]
          }
        >
          <Input.TextArea rows={3} showCount={outcome === "keep"} />
        </Form.Item>
        <div className="form-actions">
          <Button type="primary" htmlType="submit" loading={busy}>
            Gửi cách xử lý
          </Button>
        </div>
      </Form>
    </>
  );
}
