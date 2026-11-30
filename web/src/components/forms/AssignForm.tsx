// SPDX-License-Identifier: Apache-2.0
import { App, Checkbox, DatePicker, Form, Input, InputNumber, Modal, Segmented, Select } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { useState } from "react";
import { useDirectory } from "../../app/directory";
import { evaluableBy } from "../../app/people";
import { useLoad } from "../../hooks/useLoad";
import { BASIS, periodName } from "../../model/status";
import type { Assignment, Period } from "../../model/types";
import { post } from "../../services/api";
import { startFlow } from "../../services/workflow";
import { reasonRule } from "../../utils/rules";
import { approvedProducts, productLabel } from "./products";

interface Values {
  official_id: number;
  basis: Assignment["basis"];
  product_id?: number;
  title: string;
  output?: string;
  coefficient?: number;
  hours?: number;
  outside_reason?: string;
  quantity: number;
  share: number;
  due_on: Dayjs;
  needs_file: boolean;
}

interface Props {
  open: boolean;
  period: Period;
  onClose: () => void;
  onDone: () => void;
}

export function AssignForm({ open, period, onClose, onDone }: Props) {
  const { me, officials, units, config } = useDirectory();
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const basis = Form.useWatch("basis", form) ?? "catalog";
  const [busy, setBusy] = useState(false);
  const products = useLoad(() => approvedProducts(period.year), [period.year]);
  const people = evaluableBy(me, officials, units);
  const full = { width: "100%" };

  function choose(id: number) {
    const product = products.data?.find((item) => item.id === id);
    if (product) {
      form.setFieldsValue({
        output: product.output,
        needs_file: product.needs_file,
        title: form.getFieldValue("title") || product.task,
      });
    }
  }

  async function save(values: Values) {
    setBusy(true);
    try {
      const [row] = await post<Assignment[]>("assignments", {
        period_id: period.id,
        official_id: values.official_id,
        basis: values.basis,
        product_id: values.basis === "catalog" ? values.product_id : null,
        title: values.title.trim(),
        output: values.basis === "catalog" ? null : values.output?.trim(),
        coefficient: values.basis === "outside" ? values.coefficient : null,
        hours: values.basis === "hours" ? values.hours : null,
        outside_reason: values.basis === "outside" ? values.outside_reason?.trim() : null,
        quantity: values.quantity,
        share: values.share / 100,
        due_on: values.due_on.format("YYYY-MM-DD"),
        needs_file: values.needs_file,
      });
      try {
        await startFlow({ assignment_id: row!.id });
        message.success(`Đã giao công việc số ${row!.id}.`);
      } catch (error) {
        message.warning(
          `Đã lưu công việc số ${row!.id} nhưng chưa gửi được: ${(error as Error).message} Hãy bấm Gửi lại trong danh sách.`,
        );
      }
      form.resetFields();
      onDone();
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={`Giao công việc, ${periodName(period)}`}
      open={open}
      width={720}
      okText="Giao công việc"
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
        initialValues={{ basis: "catalog", quantity: 1, share: 100, needs_file: true, due_on: dayjs(period.due_to) }}
        onValuesChange={(changed: Partial<Values>) => {
          if (changed.basis) {
            form.setFieldsValue({ needs_file: changed.basis !== "hours" });
          }
        }}
      >
        <Form.Item
          name="official_id"
          label="Người thực hiện"
          rules={[{ required: true, message: "Hãy chọn người thực hiện" }]}
        >
          <Select
            showSearch
            optionFilterProp="label"
            options={people.map((person) => ({ value: person.id, label: `${person.full_name}, ${person.title}` }))}
            style={full}
          />
        </Form.Item>
        <Form.Item name="basis" label="Căn cứ giao">
          <Segmented
            block
            options={(["catalog", "outside", "hours"] as const).map((value) => ({ value, label: BASIS[value] }))}
          />
        </Form.Item>
        {basis === "catalog" && (
          <Form.Item
            name="product_id"
            label="Sản phẩm trong danh mục"
            rules={[{ required: true, message: "Hãy chọn sản phẩm" }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              loading={products.loading}
              notFoundContent={`Năm ${period.year} chưa có danh mục đã phê duyệt`}
              options={(products.data ?? []).map((product) => ({ value: product.id, label: productLabel(product) }))}
              onChange={choose}
              style={full}
            />
          </Form.Item>
        )}
        <Form.Item
          name="title"
          label="Tên công việc"
          rules={[{ required: true, whitespace: true, message: "Hãy nhập tên công việc" }, { max: 500 }]}
        >
          <Input />
        </Form.Item>
        {basis !== "catalog" && (
          <Form.Item
            name="output"
            label="Sản phẩm đầu ra"
            rules={[{ required: true, whitespace: true, message: "Hãy nhập sản phẩm đầu ra" }, { max: 200 }]}
          >
            <Input placeholder={basis === "hours" ? "Ví dụ: Buổi tiếp công dân" : "Ví dụ: Báo cáo"} />
          </Form.Item>
        )}
        {basis === "outside" && (
          <>
            <Form.Item name="coefficient" label="Hệ số quy đổi" rules={[{ required: true, message: "Hãy nhập hệ số" }]}>
              <InputNumber min={0.1} step={0.1} decimalSeparator="," style={full} />
            </Form.Item>
            <Form.Item
              name="outside_reason"
              label="Lý do giao ngoài danh mục"
              rules={[reasonRule(config.min_reason_length, "Lý do")]}
            >
              <Input.TextArea rows={3} showCount />
            </Form.Item>
          </>
        )}
        {basis === "hours" && (
          <Form.Item
            name="hours"
            label="Số giờ làm"
            extra="Hệ số được quy đổi theo số giờ làm một sản phẩm chuẩn của danh mục."
            rules={[{ required: true, message: "Hãy nhập số giờ" }]}
          >
            <InputNumber min={0.5} step={0.5} decimalSeparator="," style={full} />
          </Form.Item>
        )}
        <div className="form-row">
          <Form.Item name="quantity" label="Số lượng" rules={[{ required: true, message: "Hãy nhập số lượng" }]}>
            <InputNumber min={0.01} step={1} decimalSeparator="," style={full} />
          </Form.Item>
          <Form.Item
            name="share"
            label="Tỷ trọng phần việc (%)"
            rules={[{ required: true, message: "Hãy nhập tỷ trọng" }]}
          >
            <InputNumber min={1} max={100} step={5} style={full} />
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
        <Form.Item name="needs_file" valuePropName="checked">
          <Checkbox disabled={basis === "catalog"}>Phải nộp file sản phẩm khi báo xong</Checkbox>
        </Form.Item>
      </Form>
    </Modal>
  );
}
