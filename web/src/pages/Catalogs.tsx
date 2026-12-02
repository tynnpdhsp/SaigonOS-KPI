// SPDX-License-Identifier: Apache-2.0
import { PlusOutlined } from "@ant-design/icons";
import { App, Button, Form, Input, InputNumber, Modal, Select, Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useState } from "react";
import { useDirectory } from "../app/directory";
import { nameOf } from "../app/people";
import type { PageProps } from "../app/routes";
import { LoadError } from "../components/LoadError";
import { PageHead } from "../components/PageHead";
import { Panel } from "../components/Panel";
import { emptyText } from "../components/tablePresets";
import { useLiveVersion } from "../hooks/useLiveVersion";
import { useLoad } from "../hooks/useLoad";
import { CATALOG_STATE } from "../model/status";
import type { Catalog } from "../model/types";
import { get, post } from "../services/api";
import { dateTime, number } from "../utils/format";

type Row = Catalog & { products: number };

interface Values {
  year: number;
  name: string;
  standard_hours?: number;
}

export function Catalogs({ go }: PageProps) {
  const { officials, personnel, current, periods } = useDirectory();
  const { message } = App.useApp();
  const version = useLiveVersion();
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form] = Form.useForm<Values>();
  const year = current?.year ?? periods.at(-1)!.year;
  const loaded = useLoad(async () => {
    const [catalogs, products] = await Promise.all([
      get<Catalog[]>("catalogs?order=year.desc,id.desc"),
      get<{ catalog_id: number }[]>("products?select=catalog_id"),
    ]);
    return catalogs.map((catalog) => ({ ...catalog, products: products.filter((item) => item.catalog_id === catalog.id).length }));
  }, [version]);

  async function create(values: Values) {
    setBusy(true);
    try {
      const [row] = await post<Catalog[]>("catalogs", {
        year: values.year,
        name: values.name.trim(),
        standard_hours: values.standard_hours ?? null,
      });
      message.success(`Đã lập ${row!.name}.`);
      setCreating(false);
      go(`catalogs/${row!.id}`);
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const columns: ColumnsType<Row> = [
    { title: "Năm", dataIndex: "year", width: 100, align: "center" },
    { title: "Tên danh mục", dataIndex: "name", render: (name: string) => <strong>{name}</strong> },
    { title: "Số sản phẩm", dataIndex: "products", width: 150, align: "center", render: (value: number) => number(value, 0) },
    {
      title: "Trạng thái",
      key: "status",
      width: 170,
      align: "center",
      render: (_, row) => <Tag color={CATALOG_STATE[row.status].color}>{CATALOG_STATE[row.status].label}</Tag>,
    },
    {
      title: "Trình phê duyệt",
      key: "submitted",
      width: 220,
      render: (_, row) =>
        row.submitted_at ? (
          <div className="cell-stack left-stack">
            <span>{nameOf(officials, row.submitted_by)}</span>
            <span className="muted">{dateTime(row.submitted_at)}</span>
          </div>
        ) : (
          <span className="muted">–</span>
        ),
    },
    {
      title: "Phê duyệt lúc",
      key: "approved",
      width: 180,
      align: "center",
      render: (_, row) => (row.approved_at ? dateTime(row.approved_at) : <span className="muted">–</span>),
    },
  ];

  return (
    <>
      <PageHead
        title="Danh mục sản phẩm"
        text="Tổ chức cán bộ lập danh mục sản phẩm và hệ số quy đổi rồi trình người đứng đầu cơ quan quản lý phê duyệt (khoản 2 Điều 13)."
      >
        {personnel && (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              form.setFieldsValue({ year: year + 1, name: `Danh mục sản phẩm năm ${year + 1}`, standard_hours: undefined });
              setCreating(true);
            }}
          >
            Lập danh mục
          </Button>
        )}
      </PageHead>
      <Panel title="Các danh mục" extra={<span className="muted">Mỗi năm giao việc theo danh mục đã được phê duyệt</span>} flush>
        {loaded.error ? (
          <LoadError message={loaded.error} onRetry={loaded.reload} />
        ) : (
          <Table
            rowKey="id"
            tableLayout="fixed"
            loading={loaded.loading && !loaded.data}
            dataSource={loaded.data ?? []}
            columns={columns}
            pagination={false}
            locale={emptyText("Chưa có danh mục nào")}
            scroll={{ x: 1000 }}
            rowClassName={(row) => (row.status === "submitted" ? "clickable needs-me" : "clickable")}
            onRow={(row) => ({ onClick: () => go(`catalogs/${row.id}`) })}
          />
        )}
      </Panel>
      <Modal
        title="Lập danh mục sản phẩm"
        open={creating}
        okText="Lập danh mục"
        cancelText="Đóng"
        confirmLoading={busy}
        onOk={() => form.submit()}
        onCancel={() => setCreating(false)}
      >
        <Form form={form} layout="vertical" onFinish={(values) => void create(values)} requiredMark={false}>
          <Form.Item name="year" label="Năm áp dụng" rules={[{ required: true, message: "Hãy chọn năm" }]}>
            <Select options={[year, year + 1].map((value) => ({ value, label: `Năm ${value}` }))} />
          </Form.Item>
          <Form.Item
            name="name"
            label="Tên danh mục"
            rules={[
              { required: true, whitespace: true, message: "Hãy nhập tên danh mục" },
              { max: 200, message: "Tối đa 200 ký tự" },
            ]}
          >
            <Input />
          </Form.Item>
          <Form.Item
            name="standard_hours"
            label="Số giờ làm một sản phẩm chuẩn (không bắt buộc)"
            extra="Dùng để quy đổi công việc tính theo giờ ra sản phẩm chuẩn."
          >
            <InputNumber min={0.5} step={0.5} decimalSeparator="," style={{ width: "100%" }} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
