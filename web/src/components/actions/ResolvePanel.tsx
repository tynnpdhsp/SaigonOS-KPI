// SPDX-License-Identifier: Apache-2.0
import { App, Button, DatePicker, Form, Input, InputNumber, Radio, Select, Tag } from "antd";
import type { Dayjs } from "dayjs";
import { useState } from "react";
import { useDirectory } from "../../app/directory";
import { levelOf, RATING_LEVELS } from "../../model/status";
import type { AppealCase, LevelCode } from "../../model/types";
import { rpc } from "../../services/api";
import { printAnnualForm, printMonthlyForm } from "../../services/documents";
import { points } from "../../utils/format";
import { reasonRule } from "../../utils/rules";

interface Values {
  outcome: "accept" | "reject";
  general_points?: number;
  result_points?: number;
  level?: LevelCode;
  decision_number?: string;
  decision_date?: Dayjs;
  handling?: string;
  response: string;
}

export interface Standing {
  general_points?: number | null;
  result_points?: number | null;
  total?: number | null;
  level?: LevelCode;
  version: number;
}

interface Props {
  appeal: AppealCase;
  standing: Standing | undefined;
  levels?: LevelCode[];
  onDone: () => void;
}

export function ResolvePanel({ appeal, standing, levels, onDone }: Props) {
  const { config } = useDirectory();
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const outcome = Form.useWatch("outcome", form);
  const general = Form.useWatch("general_points", form);
  const result = Form.useWatch("result_points", form);
  const [busy, setBusy] = useState<string>();
  const monthly = appeal.period_id !== null;
  const accepting = outcome === "accept";
  const total = typeof general === "number" && typeof result === "number" ? general + result : null;
  const level = levelOf(total, config);
  const full = { width: "100%" };

  async function decide(values: Values) {
    setBusy("Đang ghi kết quả");
    try {
      const accepted = values.outcome === "accept";
      await rpc("decide_appeal", {
        appeal: appeal.id,
        accepted,
        response: values.response.trim(),
        general_points: accepted && monthly ? values.general_points : null,
        result_points: accepted && monthly ? values.result_points : null,
        level: accepted && !monthly ? values.level : null,
        decision_number: accepted && !monthly ? values.decision_number?.trim() : null,
        decision_date: accepted && !monthly ? values.decision_date?.format("YYYY-MM-DD") : null,
        handling: accepted && !monthly ? values.handling?.trim() || null : null,
      });
    } catch (error) {
      message.error((error as Error).message);
      setBusy(undefined);
      return;
    }
    if (values.outcome === "reject") {
      message.success(`Đã trả lời kiến nghị số ${appeal.id}.`);
    } else {
      setBusy("Đang in phiếu");
      try {
        if (monthly) {
          await printMonthlyForm(appeal.period_id!, appeal.official_id);
        } else {
          await printAnnualForm(appeal.official_id, appeal.year);
        }
        message.success(`Đã ghi kết quả mới và in phiếu ${monthly ? "Mẫu 01" : "Mẫu 02"} theo kết quả mới.`);
      } catch (error) {
        message.warning(`Đã ghi kết quả mới nhưng chưa in được phiếu: ${(error as Error).message}`);
      }
    }
    setBusy(undefined);
    onDone();
  }

  return (
    <Form
      form={form}
      layout="vertical"
      onFinish={decide}
      requiredMark={false}
      initialValues={{
        general_points: standing?.general_points ?? undefined,
        result_points: standing?.result_points ?? undefined,
        level: levels?.length === 1 ? levels[0] : undefined,
      }}
    >
      <Form.Item name="outcome" label="Kết quả giải quyết" rules={[{ required: true, message: "Hãy chọn kết quả" }]}>
        <Radio.Group optionType="button" buttonStyle="solid">
          <Radio.Button value="accept">Chấp nhận</Radio.Button>
          <Radio.Button value="reject">Không chấp nhận</Radio.Button>
        </Radio.Group>
      </Form.Item>
      {accepting && monthly && (
        <>
          <Form.Item
            name="general_points"
            label={`Điểm tiêu chí chung mới, tối đa ${config.general_max}`}
            rules={[{ required: true, message: "Hãy nhập điểm" }]}
          >
            <InputNumber min={0} max={config.general_max} step={0.5} precision={2} decimalSeparator="," style={full} />
          </Form.Item>
          <Form.Item
            name="result_points"
            label={`Điểm tiêu chí kết quả mới, tối đa ${config.result_max}`}
            rules={[{ required: true, message: "Hãy nhập điểm" }]}
          >
            <InputNumber min={0} max={config.result_max} step={0.5} precision={2} decimalSeparator="," style={full} />
          </Form.Item>
          <div className="resolve-total">
            <span className="muted">Tổng điểm mới</span>
            <strong className="fact-number">{points(total)}</strong>
            {level && <Tag color={level.color}>{level.label}</Tag>}
          </div>
        </>
      )}
      {accepting && !monthly && (
        <>
          <Form.Item
            name="level"
            label="Mức xếp loại mới"
            rules={[{ required: true, message: "Hãy chọn mức xếp loại" }]}
            extra={levels && levels.length === 0 ? "Công chức này không thuộc diện xếp loại theo điểm của năm." : undefined}
          >
            <Select
              options={(levels ?? (Object.keys(RATING_LEVELS) as LevelCode[])).map((value) => ({
                value,
                label: RATING_LEVELS[value],
              }))}
              placeholder="Chọn mức"
            />
          </Form.Item>
          <div className="form-row two">
            <Form.Item
              name="decision_number"
              label="Số quyết định thay thế"
              rules={[
                { required: true, whitespace: true, message: "Hãy nhập số quyết định" },
                { max: 50, message: "Tối đa 50 ký tự" },
              ]}
            >
              <Input placeholder="Ví dụ 130/QĐ-SKHCN" />
            </Form.Item>
            <Form.Item name="decision_date" label="Ngày ký" rules={[{ required: true, message: "Hãy chọn ngày ký" }]}>
              <DatePicker format="DD/MM/YYYY" placeholder="Chọn ngày" style={full} />
            </Form.Item>
          </div>
          <Form.Item name="handling" label="Đề xuất phương án xử lý (nếu có)" rules={[{ max: 4000, message: "Tối đa 4000 ký tự" }]}>
            <Input.TextArea rows={2} />
          </Form.Item>
        </>
      )}
      <Form.Item
        name="response"
        label="Trả lời kiến nghị"
        rules={[reasonRule(config.min_reason_length, "Trả lời kiến nghị")]}
      >
        <Input.TextArea rows={4} showCount maxLength={4000} />
      </Form.Item>
      <div className="form-actions">
        <Button type="primary" htmlType="submit" loading={busy !== undefined}>
          {busy ?? "Ghi kết quả giải quyết"}
        </Button>
      </div>
    </Form>
  );
}
