// SPDX-License-Identifier: Apache-2.0
import {
  CheckCircleFilled,
  CloseOutlined,
  ExclamationCircleFilled,
  LoadingOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import { App, Button, Form, Input, InputNumber, Modal, Upload } from "antd";
import { useState } from "react";
import { useDirectory } from "../../app/directory";
import type { Assignment } from "../../model/types";
import { rpc } from "../../services/api";
import { ACCEPTED, sendFile, shareFile } from "../../services/files";
import { finishStep } from "../../services/workflow";
import { number } from "../../utils/format";
import { reasonRule } from "../../utils/rules";
import { Strip } from "../Strip";

interface Picked {
  key: string;
  name: string;
  state: "sending" | "clean" | "infected" | "failed";
  id?: string;
  error?: string;
}

interface Props {
  task: Assignment;
  reviewer: string | null;
  onDone: () => void;
}

export function ReportPanel({ task, reviewer, onDone }: Props) {
  const { config } = useDirectory();
  const { message } = App.useApp();
  const [form] = Form.useForm<{ done: number; comment?: string }>();
  const [unable] = Form.useForm<{ reason: string }>();
  const [files, setFiles] = useState<Picked[]>([]);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const clean = files.filter((item) => item.state === "clean");
  const sending = files.some((item) => item.state === "sending");
  const blocked = files.filter((item) => item.state === "infected" || item.state === "failed");

  function pick(file: File): false {
    const key = `${file.name}-${file.size}-${file.lastModified}-${files.length}`;
    setFiles((list) => [...list, { key, name: file.name, state: "sending" }]);
    sendFile(file)
      .then((stored) =>
        setFiles((list) =>
          list.map((item) =>
            item.key === key
              ? { ...item, id: stored.id, state: stored.status === "clean" ? "clean" : "infected" }
              : item,
          ),
        ),
      )
      .catch((error: Error) =>
        setFiles((list) =>
          list.map((item) => (item.key === key ? { ...item, state: "failed", error: error.message } : item)),
        ),
      );
    return false;
  }

  async function report(values: { done: number; comment?: string }) {
    if (task.needs_file && !clean.length) {
      message.error("Hãy chọn ít nhất một file sản phẩm.");
      return;
    }
    setBusy(true);
    try {
      if (reviewer) {
        await Promise.all(clean.map((item) => shareFile(item.id!, reviewer)));
      }
      await rpc("report_assignment", {
        task: task.id,
        done: values.done,
        file_ids: clean.map((item) => item.id),
        comment: values.comment?.trim() || null,
      });
      await finishStep(task.id, "work", "done");
      message.success(`Đã báo xong công việc số ${task.id}. Công việc đang chờ duyệt.`);
      onDone();
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function giveUp(values: { reason: string }) {
    setBusy(true);
    try {
      await rpc("report_unable", { task: task.id, reason: values.reason.trim() });
      await finishStep(task.id, "work", "unable");
      message.success(`Đã báo không làm được công việc số ${task.id}. Người duyệt sẽ xử lý.`);
      setAsking(false);
      onDone();
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Form
        form={form}
        layout="vertical"
        onFinish={report}
        initialValues={{ done: task.quantity }}
        requiredMark={false}
      >
        <Form.Item
          name="done"
          label="Số lượng hoàn thành"
          extra={
            <span className="clip" title={`Giao ${number(task.quantity, 2)} ${task.output}`}>
              Giao {number(task.quantity, 2)} {task.output}
            </span>
          }
          rules={[{ required: true, message: "Hãy nhập số lượng hoàn thành" }]}
        >
          <InputNumber min={0.01} max={task.quantity} step={1} decimalSeparator="," style={{ width: "100%" }} />
        </Form.Item>
        <Form.Item
          label={task.needs_file ? "File sản phẩm" : "File sản phẩm (không bắt buộc)"}
          required={task.needs_file}
        >
          <Upload multiple accept={ACCEPTED} beforeUpload={pick} showUploadList={false}>
            <Button icon={<UploadOutlined />}>Chọn file</Button>
          </Upload>
          <div className="muted form-hint">PDF, ảnh, Word, Excel, CSV, tối đa 10 MB mỗi file.</div>
          {files.length > 0 && (
            <ul className="picked">
              {files.map((item) => (
                <li key={item.key} className={item.state}>
                  {item.state === "sending" && <LoadingOutlined />}
                  {item.state === "clean" && <CheckCircleFilled />}
                  {(item.state === "infected" || item.state === "failed") && <ExclamationCircleFilled />}
                  <div className="picked-text">
                    <span className="picked-name">{item.name}</span>
                    <span className="picked-state">
                      {item.state === "sending" && "Đang tải lên và quét mã độc"}
                      {item.state === "clean" && "Không có mã độc"}
                      {item.state === "infected" && "Có mã độc nên không nộp được"}
                      {item.state === "failed" && item.error}
                    </span>
                  </div>
                  <Button
                    type="text"
                    size="small"
                    icon={<CloseOutlined />}
                    aria-label={`Bỏ ${item.name}`}
                    onClick={() => setFiles((list) => list.filter((other) => other.key !== item.key))}
                  />
                </li>
              ))}
            </ul>
          )}
        </Form.Item>
        <Form.Item
          name="comment"
          label="Ghi chú cho người duyệt"
          rules={[{ max: 2000, message: "Ghi chú dài tối đa 2000 ký tự" }]}
        >
          <Input.TextArea rows={3} />
        </Form.Item>
        {blocked.length > 0 && <Strip tone="error">Hãy bỏ file có lỗi hoặc có mã độc trước khi báo xong.</Strip>}
        <div className="form-actions">
          <Button type="primary" htmlType="submit" loading={busy} disabled={sending || blocked.length > 0}>
            Báo xong
          </Button>
          <Button onClick={() => setAsking(true)} disabled={busy}>
            Báo không làm được
          </Button>
        </div>
      </Form>
      <Modal
        title={`Báo không làm được công việc số ${task.id}`}
        open={asking}
        okText="Gửi"
        cancelText="Đóng"
        confirmLoading={busy}
        onOk={() => unable.submit()}
        onCancel={() => setAsking(false)}
        destroyOnHidden
      >
        <Form form={unable} layout="vertical" onFinish={giveUp} requiredMark={false} preserve={false}>
          <Strip tone="warn">
            Công việc vẫn tính vào tổng số công việc được giao của bạn. Người duyệt sẽ chuyển công việc cho người khác
            hoặc giữ bạn làm tiếp.
          </Strip>
          <Form.Item name="reason" label="Lý do" rules={[reasonRule(config.min_reason_length, "Lý do")]}>
            <Input.TextArea rows={4} showCount />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
