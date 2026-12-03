// SPDX-License-Identifier: Apache-2.0
import { App, Form, Input, Modal, Select } from "antd";
import { useEffect, useState } from "react";
import { useDirectory } from "../../app/directory";
import { evaluatorOf, raterOf } from "../../app/people";
import { useLoad } from "../../hooks/useLoad";
import { periodName, RATING_LEVELS } from "../../model/status";
import type { AnnualRating, AppealCase, Score } from "../../model/types";
import { get, post } from "../../services/api";
import { startAppeal } from "../../services/workflow";
import { points } from "../../utils/format";

interface Values {
  subject: string;
  content: string;
}

interface Props {
  open: boolean;
  subject?: string;
  onClose: () => void;
  onDone: (id: number) => void;
}

export function AppealForm({ open, subject, onClose, onDone }: Props) {
  const { me, officials, units, periods, config } = useDirectory();
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const chosen = Form.useWatch("subject", form);
  const [busy, setBusy] = useState(false);
  const loaded = useLoad(async () => {
    if (!open) {
      return undefined;
    }
    const [results, ratings, appeals] = await Promise.all([
      get<Score[]>(`current_results?official_id=eq.${me.id}&total=not.is.null&select=period_id,total,version`),
      get<AnnualRating[]>(`annual_ratings?official_id=eq.${me.id}&select=year,version,level&order=year.desc,version.desc`),
      get<AppealCase[]>(`appeal_cases?official_id=eq.${me.id}&status=eq.open&select=id,period_id,year`),
    ]);
    return { results, ratings, appeals };
  }, [open]);

  useEffect(() => {
    if (open) {
      form.setFieldsValue({ subject });
    }
  }, [open, subject]);

  const data = loaded.data;
  const pending = (key: string) =>
    data?.appeals.find((appeal) => key === (appeal.period_id ? `p:${appeal.period_id}` : `y:${appeal.year}`));
  const label = (key: string, text: string) => {
    const existing = pending(key);
    return existing ? `${text}, đang có kiến nghị số ${existing.id}` : text;
  };
  const months = [...periods]
    .reverse()
    .flatMap((period) => {
      const row = data?.results.find((item) => item.period_id === period.id);
      if (!row) {
        return [];
      }
      const key = `p:${period.id}`;
      const text = `${periodName(period)}: ${points(row.total)} điểm${(row.version ?? 1) > 1 ? `, bản ${row.version}` : ""}`;
      return [{ value: key, label: label(key, text), disabled: pending(key) !== undefined }];
    });
  const years = [...new Map((data?.ratings ?? []).map((rating) => [rating.year, rating])).values()].map((rating) => {
    const key = `y:${rating.year}`;
    return { value: key, label: label(key, `Năm ${rating.year}: ${RATING_LEVELS[rating.level]}`), disabled: pending(key) !== undefined };
  });
  const options = [
    ...(years.length ? [{ label: "Xếp loại chất lượng năm", options: years }] : []),
    ...(months.length ? [{ label: "Kết quả tháng đã khóa", options: months }] : []),
  ];
  const resolver = chosen?.startsWith("y:") ? raterOf(me, officials, units) : evaluatorOf(me, officials, units);

  async function send(values: Values) {
    setBusy(true);
    try {
      const [kind, value] = values.subject.split(":");
      const [row] = await post<AppealCase[]>("appeals", {
        official_id: me.id,
        period_id: kind === "p" ? Number(value) : null,
        year: kind === "y" ? Number(value) : null,
        content: values.content.trim(),
      });
      try {
        await startAppeal(row!.id);
        message.success(`Đã gửi kiến nghị số ${row!.id}.`);
      } catch (error) {
        message.warning(`Đã lưu kiến nghị số ${row!.id} nhưng chưa gửi được: ${(error as Error).message}`);
      }
      form.resetFields();
      onDone(row!.id);
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Gửi kiến nghị về kết quả đánh giá, xếp loại"
      open={open}
      width={680}
      okText="Gửi kiến nghị"
      cancelText="Đóng"
      confirmLoading={busy}
      onOk={() => form.submit()}
      onCancel={onClose}
    >
      <Form form={form} layout="vertical" onFinish={send} requiredMark={false}>
        <Form.Item
          name="subject"
          label="Kiến nghị về"
          rules={[{ required: true, message: "Hãy chọn kết quả muốn kiến nghị" }]}
          extra={
            chosen
              ? `Người giải quyết: ${resolver?.full_name ?? "chưa có"}. Hạn giải quyết là ${config.appeal_days} ngày làm việc kể từ ngày gửi (Điều 22).`
              : "Kiến nghị được về kết quả tháng đã khóa và về xếp loại năm đã có quyết định."
          }
        >
          <Select
            options={options}
            loading={loaded.loading}
            placeholder="Chọn tháng hoặc năm"
            notFoundContent="Chưa có kết quả nào đã khóa hoặc đã có quyết định"
          />
        </Form.Item>
        <Form.Item
          name="content"
          label="Nội dung kiến nghị"
          rules={[
            { required: true, whitespace: true, message: "Hãy ghi nội dung kiến nghị" },
            { max: 4000, message: "Nội dung dài tối đa 4000 ký tự" },
          ]}
        >
          <Input.TextArea rows={6} showCount maxLength={4000} placeholder="Nêu kết quả chưa đúng ở đâu và căn cứ" />
        </Form.Item>
      </Form>
    </Modal>
  );
}
