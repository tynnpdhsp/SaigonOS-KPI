// SPDX-License-Identifier: Apache-2.0
import { App, Button, Form, Input, InputNumber, Popconfirm } from "antd";
import { useState } from "react";
import type { Assignment, WorkLog } from "../model/types";
import { post, remove } from "../services/api";
import { date, number, today } from "../utils/format";
import { Panel } from "./Panel";

interface Props {
  task: Assignment;
  logs: WorkLog[];
  writable: boolean;
  onChange: () => void;
}

interface Values {
  content: string;
  hours: number;
}

export function WorkLogPanel({ task, logs, writable, onChange }: Props) {
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<number>();
  const day = today();
  const total = logs.reduce((sum, log) => sum + log.hours, 0);
  const days = new Set(logs.map((log) => log.logged_on)).size;

  async function write(values: Values) {
    setBusy(true);
    try {
      await post("work_logs", { assignment_id: task.id, hours: values.hours, content: values.content.trim() });
      message.success("Đã ghi nhật ký hôm nay.");
      form.resetFields();
      onChange();
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function drop(log: WorkLog) {
    setRemoving(log.id);
    try {
      await remove(`work_logs?id=eq.${log.id}`);
      message.success("Đã xóa nhật ký.");
      onChange();
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setRemoving(undefined);
    }
  }

  return (
    <Panel
      title="Nhật ký công việc"
      extra={logs.length > 0 && <span className="muted">{`${number(total, 1)} giờ trong ${days} ngày`}</span>}
    >
      {writable && (
        <Form form={form} layout="vertical" onFinish={write} requiredMark={false} className="log-form">
          <Form.Item
            name="content"
            label="Nội dung đã làm hôm nay"
            rules={[{ required: true, whitespace: true, message: "Hãy ghi nội dung công việc đã làm" }]}
          >
            <Input.TextArea rows={3} maxLength={1000} showCount />
          </Form.Item>
          <Form.Item name="hours" label="Số giờ" rules={[{ required: true, message: "Hãy nhập số giờ" }]}>
            <InputNumber min={0.5} max={24} step={0.5} precision={1} decimalSeparator="," style={{ width: "100%" }} />
          </Form.Item>
          <div className="form-actions">
            <Button type="primary" htmlType="submit" loading={busy}>
              Ghi nhật ký
            </Button>
          </div>
          <div className="muted form-hint">
            Ngày ghi là ngày hôm nay theo giờ máy chủ. Nhật ký ghi nhầm xóa được tới hết ngày.
          </div>
        </Form>
      )}
      {logs.length > 0 ? (
        <ul className="log-list">
          {logs.map((log) => (
            <li key={log.id}>
              <div className="log-meta">
                <span>{date(log.logged_on)}</span>
                <span>{`${number(log.hours, 1)} giờ`}</span>
                {writable && log.logged_on === day && (
                  <Popconfirm
                    title="Xóa nhật ký này?"
                    okText="Xóa"
                    cancelText="Không"
                    onConfirm={() => drop(log)}
                  >
                    <Button type="link" size="small" danger className="log-remove" loading={removing === log.id}>
                      Xóa
                    </Button>
                  </Popconfirm>
                )}
              </div>
              <div className="log-content">{log.content}</div>
            </li>
          ))}
        </ul>
      ) : (
        !writable && <div className="muted">Chưa có nhật ký cho công việc này.</div>
      )}
    </Panel>
  );
}
