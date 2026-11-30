// SPDX-License-Identifier: Apache-2.0
import { App, DatePicker, Form, Input, InputNumber, Modal, Segmented, Select } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { useState } from "react";
import { useDirectory } from "../../app/directory";
import { useLoad } from "../../hooks/useLoad";
import { periodName } from "../../model/status";
import type { Period, WorkRequest } from "../../model/types";
import { post } from "../../services/api";
import { startFlow } from "../../services/workflow";
import { reasonRule } from "../../utils/rules";
import { approvedProducts, productLabel } from "./products";

interface Values {
  basis: "catalog" | "outside";
  product_id?: number;
  title: string;
  output?: string;
  coefficient?: number;
  quantity: number;
  due_on: Dayjs;
  reason: string;
}

interface Props {
  open: boolean;
  period: Period;
  onClose: () => void;
  onDone: (id: number) => void;
}

export function RequestForm({ open, period, onClose, onDone }: Props) {
  const { me, config } = useDirectory();
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const basis = Form.useWatch("basis", form) ?? "catalog";
  const [busy, setBusy] = useState(false);
  const products = useLoad(() => approvedProducts(period.year), [period.year]);
  const full = { width: "100%" };

  async function save(values: Values) {
    setBusy(true);
    try {
      const [row] = await post<WorkRequest[]>("work_requests", {
        period_id: period.id,
        official_id: me.id,
        product_id: values.basis === "catalog" ? values.product_id : null,
        title: values.title.trim(),
        output:
          values.basis === "catalog"
            ? products.data?.find((item) => item.id === values.product_id)?.output
            : values.output?.trim(),
        coefficient: values.basis === "outside" ? values.coefficient : null,
        quantity: values.quantity,
        due_on: values.due_on.format("YYYY-MM-DD"),
        reason: values.reason.trim(),
      });
      try {
        await startFlow({ request_id: row!.id });
        message.success(`Đã gửi đề xuất số ${row!.id} cho người duyệt.`);
      } catch (error) {
        message.warning(`Đã lưu đề xuất số ${row!.id} nhưng chưa gửi được: ${(error as Error).message}`);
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
      title={`Đăng ký công việc phát sinh, ${periodName(period)}`}
      open={open}
      width={680}
      okText="Gửi đề xuất"
      cancelText="Đóng"
      confirmLoading={busy}
      onOk={() => form.submit()}
      onCancel={onClose}
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={save}
        requiredMark={false}
        initialValues={{ basis: "catalog", quantity: 1, due_on: dayjs(period.due_to) }}
      >
        <Form.Item name="basis" label="Căn cứ">
          <Segmented
            block
            options={[
              { value: "catalog", label: "Sản phẩm trong danh mục" },
              { value: "outside", label: "Ngoài danh mục" },
            ]}
          />
        </Form.Item>
        {basis === "catalog" ? (
          <Form.Item name="product_id" label="Sản phẩm" rules={[{ required: true, message: "Hãy chọn sản phẩm" }]}>
            <Select
              showSearch
              optionFilterProp="label"
              loading={products.loading}
              options={(products.data ?? []).map((product) => ({ value: product.id, label: productLabel(product) }))}
              style={full}
            />
          </Form.Item>
        ) : (
          <div className="form-row two">
            <Form.Item
              name="output"
              label="Sản phẩm đầu ra"
              rules={[{ required: true, whitespace: true, message: "Hãy nhập sản phẩm đầu ra" }, { max: 200 }]}
            >
              <Input />
            </Form.Item>
            <Form.Item name="coefficient" label="Hệ số đề nghị" rules={[{ required: true, message: "Hãy nhập hệ số" }]}>
              <InputNumber min={0.1} step={0.1} decimalSeparator="," style={full} />
            </Form.Item>
          </div>
        )}
        <Form.Item
          name="title"
          label="Tên công việc"
          rules={[{ required: true, whitespace: true, message: "Hãy nhập tên công việc" }, { max: 500 }]}
        >
          <Input />
        </Form.Item>
        <div className="form-row two">
          <Form.Item name="quantity" label="Số lượng" rules={[{ required: true, message: "Hãy nhập số lượng" }]}>
            <InputNumber min={0.01} step={1} decimalSeparator="," style={full} />
          </Form.Item>
          <Form.Item name="due_on" label="Hạn hoàn thành" rules={[{ required: true, message: "Hãy chọn hạn" }]}>
            <DatePicker
              format="DD/MM/YYYY"
              allowClear={false}
              style={full}
              disabledDate={(day) =>
                day.isBefore(dayjs(period.due_from), "day") || day.isAfter(dayjs(period.due_to), "day")
              }
            />
          </Form.Item>
        </div>
        <Form.Item
          name="reason"
          label="Lý do phát sinh"
          extra="Công việc chỉ được tính điểm sau khi người duyệt chấp nhận."
          rules={[reasonRule(config.min_reason_length, "Lý do")]}
        >
          <Input.TextArea rows={3} showCount />
        </Form.Item>
      </Form>
    </Modal>
  );
}
