// SPDX-License-Identifier: Apache-2.0
import { App, Checkbox, Form, Input, InputNumber, Modal, Select } from "antd";
import { useEffect, useState } from "react";
import type { CatalogProduct, ComplexityGroup } from "../../model/types";
import { patch, post } from "../../services/api";
import { number } from "../../utils/format";

interface Values {
  task: string;
  detail?: string;
  output: string;
  level: number;
  points: number;
  needs_file: boolean;
}

interface Props {
  open: boolean;
  catalog: number;
  groups: ComplexityGroup[];
  product: CatalogProduct | undefined;
  standard: CatalogProduct | undefined;
  onClose: () => void;
  onDone: () => void;
}

export function ProductForm({ open, catalog, groups, product, standard, onClose, onDone }: Props) {
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const [busy, setBusy] = useState(false);
  const level = Form.useWatch("level", form);
  const points = Form.useWatch("points", form);
  const limit = groups.find((group) => group.level === level)?.max_points;
  const base = product?.is_standard ? points : standard?.points;
  const coefficient = typeof points === "number" && base ? Math.round((points / base) * 10) / 10 : undefined;

  useEffect(() => {
    if (open) {
      form.setFieldsValue(
        product
          ? { task: product.task, detail: product.detail ?? "", output: product.output, level: product.level, points: product.points, needs_file: product.needs_file }
          : { task: "", detail: "", output: "", level: groups[0]?.level, points: undefined, needs_file: true },
      );
    }
  }, [open, product]);

  async function save(values: Values) {
    setBusy(true);
    const body = {
      task: values.task.trim(),
      detail: values.detail?.trim() || null,
      output: values.output.trim(),
      level: values.level,
      points: values.points,
      needs_file: values.needs_file,
    };
    try {
      if (product) {
        await patch(`products?id=eq.${product.id}`, body);
      } else {
        await post("products", { catalog_id: catalog, ...body });
      }
      message.success(product ? "Đã lưu sản phẩm." : "Đã thêm sản phẩm.");
      onDone();
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={product ? "Sửa sản phẩm" : "Thêm sản phẩm"}
      open={open}
      width={680}
      okText={product ? "Lưu" : "Thêm"}
      cancelText="Đóng"
      confirmLoading={busy}
      onOk={() => form.submit()}
      onCancel={onClose}
    >
      <Form form={form} layout="vertical" onFinish={(values) => void save(values)} requiredMark={false}>
        <Form.Item
          name="task"
          label="Nhiệm vụ"
          rules={[
            { required: true, whitespace: true, message: "Hãy nhập nhiệm vụ" },
            { max: 300, message: "Tối đa 300 ký tự" },
          ]}
        >
          <Input />
        </Form.Item>
        <Form.Item name="detail" label="Công việc chi tiết (không bắt buộc)" rules={[{ max: 1000, message: "Tối đa 1000 ký tự" }]}>
          <Input.TextArea rows={2} />
        </Form.Item>
        <div className="form-row">
          <Form.Item
            name="output"
            label="Sản phẩm đầu ra"
            rules={[
              { required: true, whitespace: true, message: "Hãy nhập sản phẩm đầu ra" },
              { max: 200, message: "Tối đa 200 ký tự" },
            ]}
          >
            <Input />
          </Form.Item>
          <Form.Item name="level" label="Phân nhóm" rules={[{ required: true, message: "Hãy chọn nhóm" }]}>
            <Select
              options={groups.map((group) => ({
                value: group.level,
                label: `Nhóm ${group.level} (tối đa ${number(group.max_points, 1)} điểm)`,
              }))}
            />
          </Form.Item>
          <Form.Item
            name="points"
            label="Điểm chấm"
            rules={[{ required: true, message: "Hãy nhập điểm" }]}
            extra={coefficient !== undefined ? `Hệ số quy đổi ${number(coefficient, 1)}` : undefined}
          >
            <InputNumber min={0.5} max={limit} step={0.5} decimalSeparator="," style={{ width: "100%" }} />
          </Form.Item>
        </div>
        <Form.Item name="needs_file" valuePropName="checked">
          <Checkbox>Phải nộp file sản phẩm khi báo xong</Checkbox>
        </Form.Item>
      </Form>
    </Modal>
  );
}
