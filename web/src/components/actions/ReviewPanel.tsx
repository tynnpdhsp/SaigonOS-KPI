// SPDX-License-Identifier: Apache-2.0
import { App, Button, Form, Input, Radio } from "antd";
import { useState } from "react";
import { useDirectory } from "../../app/directory";
import type { Assignment, WorkAction } from "../../model/types";
import { rpc } from "../../services/api";
import { finishStep } from "../../services/workflow";
import { date, daysBetween, number } from "../../utils/format";
import { reasonRule } from "../../utils/rules";
import { FileList } from "../FileList";
import { Strip } from "../Strip";

interface Values {
  outcome: "approve" | "rework";
  reason?: string;
  delay_excuse?: string;
  quality_excuse?: string;
}

export function ReviewPanel({
  task,
  report,
  onDone,
}: {
  task: Assignment;
  report: WorkAction | undefined;
  onDone: () => void;
}) {
  const { config } = useDirectory();
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const outcome = Form.useWatch("outcome", form);
  const [busy, setBusy] = useState(false);
  const late = task.completed_on ? daysBetween(task.due_on, task.completed_on) : 0;
  const min = config.min_reason_length;

  async function review(values: Values) {
    setBusy(true);
    try {
      await rpc("review_assignment", {
        task: task.id,
        outcome: values.outcome,
        reason: values.reason?.trim() || null,
        delay_excuse: values.delay_excuse?.trim() || null,
        quality_excuse: values.quality_excuse?.trim() || null,
      });
      await finishStep(task.id, "review", values.outcome);
      message.success(
        values.outcome === "approve"
          ? `Đã duyệt công việc số ${task.id}.`
          : `Đã yêu cầu làm lại công việc số ${task.id}.`,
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
      <dl className="facts">
        <dt>Số lượng nộp</dt>
        <dd>
          {number(task.completed_quantity, 2)} / {number(task.quantity, 2)} {task.output}
        </dd>
        <dt>Ngày nộp</dt>
        <dd>{date(task.completed_on)}</dd>
        {report?.note && (
          <>
            <dt>Ghi chú</dt>
            <dd>{report.note}</dd>
          </>
        )}
      </dl>
      {late > 0 && (
        <Strip tone="warn">
          Nộp trễ {late} ngày so với hạn {date(task.due_on)}.
        </Strip>
      )}
      <h3 className="block-title">File sản phẩm</h3>
      <FileList ids={report?.files ?? []} />
      <Form form={form} layout="vertical" onFinish={review} requiredMark={false} className="review-form">
        <Form.Item name="outcome" label="Kết quả" rules={[{ required: true, message: "Hãy chọn kết quả" }]}>
          <Radio.Group optionType="button" buttonStyle="solid">
            <Radio.Button value="approve">Đạt</Radio.Button>
            <Radio.Button value="rework">Yêu cầu làm lại</Radio.Button>
          </Radio.Group>
        </Form.Item>
        <Form.Item
          name="reason"
          label={outcome === "rework" ? "Lý do làm lại" : "Nhận xét (không bắt buộc)"}
          rules={
            outcome === "rework"
              ? [reasonRule(min, "Lý do làm lại")]
              : [{ max: 2000, message: "Nhận xét dài tối đa 2000 ký tự" }]
          }
        >
          <Input.TextArea rows={3} showCount={outcome === "rework"} />
        </Form.Item>
        <Form.Item
          name="delay_excuse"
          label="Chậm do nguyên nhân khách quan (nếu có)"
          extra="Khi được xác nhận, công việc không bị trừ điểm tiến độ."
          rules={[reasonRule(min, "Nguyên nhân chậm", false)]}
        >
          <Input.TextArea rows={2} />
        </Form.Item>
        <Form.Item
          name="quality_excuse"
          label="Làm lại do nguyên nhân khách quan (nếu có)"
          extra="Khi được xác nhận, các lần làm lại không bị trừ điểm chất lượng."
          rules={[reasonRule(min, "Nguyên nhân làm lại", false)]}
        >
          <Input.TextArea rows={2} />
        </Form.Item>
        <div className="form-actions">
          <Button type="primary" htmlType="submit" loading={busy}>
            Gửi kết quả duyệt
          </Button>
        </div>
      </Form>
    </>
  );
}
