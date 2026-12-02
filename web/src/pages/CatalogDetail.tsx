// SPDX-License-Identifier: Apache-2.0
import { DownloadOutlined, PlusOutlined, UploadOutlined } from "@ant-design/icons";
import { App, Button, Form, Grid, Input, Modal, Popconfirm, Result, Skeleton, Space, Steps, Table, Tag, Timeline, Upload } from "antd";
import type { ColumnsType } from "antd/es/table";
import { type ReactNode, useState } from "react";
import { useDirectory } from "../app/directory";
import { nameOf } from "../app/people";
import { idOf, type PageProps } from "../app/routes";
import { FactStrip } from "../components/FactStrip";
import { CatalogImport } from "../components/forms/CatalogImport";
import { GroupsForm } from "../components/forms/GroupsForm";
import { ProductForm } from "../components/forms/ProductForm";
import { LoadError } from "../components/LoadError";
import { PageHead } from "../components/PageHead";
import { Panel } from "../components/Panel";
import { Strip } from "../components/Strip";
import { emptyText } from "../components/tablePresets";
import { useLiveVersion } from "../hooks/useLiveVersion";
import { useLoad } from "../hooks/useLoad";
import { CATALOG_STATE } from "../model/status";
import type { Catalog, CatalogProduct, CatalogReview, ComplexityGroup } from "../model/types";
import { get, remove, rpc } from "../services/api";
import { type CatalogFile, catalogTemplate, readCatalogFile, TEMPLATE_FILE } from "../utils/catalogFile";
import { date, dateTime, number } from "../utils/format";
import { reasonRule } from "../utils/rules";

const ACTIONS: Record<CatalogReview["action"], { text: string; color: string }> = {
  submit: { text: "Trình phê duyệt", color: "blue" },
  return: { text: "Trả lại", color: "red" },
  approve: { text: "Phê duyệt", color: "green" },
};

export function CatalogDetail({ go, path }: PageProps) {
  const id = idOf(path);
  const { officials, personnel, superior, config } = useDirectory();
  const { message } = App.useApp();
  const wide = Grid.useBreakpoint().lg ?? true;
  const version = useLiveVersion();
  const [editing, setEditing] = useState<CatalogProduct | "new">();
  const [grouping, setGrouping] = useState(false);
  const [parsed, setParsed] = useState<{ file: string; data: CatalogFile }>();
  const [returning, setReturning] = useState(false);
  const [busy, setBusy] = useState<string>();
  const [form] = Form.useForm<{ reason: string }>();
  const loaded = useLoad(async () => {
    const [catalogs, groups, products, reviews] = await Promise.all([
      get<Catalog[]>(`catalogs?id=eq.${id}`),
      get<ComplexityGroup[]>(`complexity_groups?catalog_id=eq.${id}&order=level`),
      get<CatalogProduct[]>(`catalog_products?catalog_id=eq.${id}&order=level,id`),
      get<CatalogReview[]>(`catalog_reviews?catalog_id=eq.${id}&order=id`),
    ]);
    return catalogs[0] ? { catalog: catalogs[0], groups, products, reviews } : null;
  }, [id, version]);

  if (loaded.error) {
    return <LoadError message={loaded.error} onRetry={loaded.reload} />;
  }
  if (loaded.data === undefined) {
    return <Skeleton active paragraph={{ rows: 10 }} />;
  }
  if (loaded.data === null) {
    return (
      <Result
        status="404"
        title={`Không có danh mục số ${id}`}
        extra={<Button onClick={() => go("catalogs")}>Về danh sách danh mục</Button>}
      />
    );
  }

  const { catalog, groups, products, reviews } = loaded.data;
  const editable = personnel && catalog.status === "draft";
  const reviewing = superior && catalog.status === "submitted";
  const standard = products.find((product) => product.is_standard);
  const last = reviews.at(-1);
  const approver = [...reviews].reverse().find((review) => review.action === "approve");

  async function run(key: string, action: () => Promise<unknown>, done: string) {
    setBusy(key);
    try {
      await action();
      message.success(done);
      loaded.reload();
      return true;
    } catch (error) {
      message.error((error as Error).message);
      return false;
    } finally {
      setBusy(undefined);
    }
  }

  async function pick(file: File) {
    setParsed({ file: file.name, data: await readCatalogFile(file) });
    return false;
  }

  async function template() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(await catalogTemplate());
    link.download = TEMPLATE_FILE;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  async function sendBack(values: { reason: string }) {
    const ok = await run(
      "return",
      () => rpc("return_catalog", { catalog: catalog.id, reason: values.reason.trim() }),
      `Đã trả lại ${catalog.name}.`,
    );
    if (ok) {
      setReturning(false);
      form.resetFields();
    }
  }

  let status: ReactNode;
  if (catalog.status === "approved") {
    status = (
      <Strip tone="ok">
        {approver ? `${nameOf(officials, approver.acted_by)} phê duyệt ngày ${date(approver.acted_at)}. ` : ""}Công việc năm {catalog.year} được
        giao theo danh mục này.
      </Strip>
    );
  } else if (catalog.status === "submitted") {
    status = reviewing ? (
      <Strip>Danh mục chờ bạn phê duyệt. Trả lại thì ghi rõ lý do để tổ chức cán bộ sửa.</Strip>
    ) : (
      <Strip>Đang chờ người đứng đầu cơ quan quản lý phê duyệt.</Strip>
    );
  } else if (last?.action === "return") {
    status = (
      <Strip tone="warn">
        {nameOf(officials, last.acted_by)} trả lại ngày {date(last.acted_at)}: {last.reason}
      </Strip>
    );
  } else {
    status = <Strip>Danh mục đang là bản nháp. Tổ chức cán bộ sửa hoặc nhập từ file Excel rồi trình phê duyệt.</Strip>;
  }

  const steps = [
    { title: "Lập danh mục", content: "Tổ chức cán bộ lập, sửa" },
    {
      title: "Trình phê duyệt",
      content: catalog.submitted_at && catalog.status !== "draft" ? `${nameOf(officials, catalog.submitted_by)} trình ngày ${date(catalog.submitted_at)}` : "Chưa trình",
    },
    {
      title: "Phê duyệt",
      content: approver ? `${nameOf(officials, approver.acted_by)} phê duyệt ngày ${date(approver.acted_at)}` : "Người đứng đầu cơ quan quản lý",
    },
  ];
  const current = catalog.status === "approved" ? 3 : catalog.status === "submitted" ? 2 : 0;

  const columns: ColumnsType<CatalogProduct> = [
    { title: "Stt", key: "index", width: 70, align: "center", render: (_, __, index) => index + 1 },
    {
      title: "Nhiệm vụ và công việc chi tiết",
      key: "task",
      render: (_, product) => (
        <div className="cell-task">
          <div className="task-title">
            <span>{product.task}</span>
            {product.is_standard && (
              <Tag color="blue" className="task-kind">
                Sản phẩm chuẩn
              </Tag>
            )}
          </div>
          {product.detail && <div className="task-output">{product.detail}</div>}
        </div>
      ),
    },
    { title: "Sản phẩm đầu ra", dataIndex: "output", width: 180 },
    { title: "Nhóm", dataIndex: "level", width: 90, align: "center" },
    { title: "Điểm", dataIndex: "points", width: 90, align: "center", render: (value: number) => number(value, 1) },
    {
      title: "Hệ số",
      dataIndex: "coefficient",
      width: 100,
      align: "center",
      render: (value: number | null) => <strong className="score-total">{number(value, 1)}</strong>,
    },
    ...(editable
      ? ([
          {
            title: "Thao tác",
            key: "actions",
            width: 260,
            render: (_, product) => (
              <Space size={4} wrap>
                <Button size="small" onClick={() => setEditing(product)}>
                  Sửa
                </Button>
                {!product.is_standard && (
                  <Button
                    size="small"
                    loading={busy === `standard:${product.id}`}
                    onClick={() =>
                      void run(`standard:${product.id}`, () => rpc("choose_standard", { product: product.id }), `Đã chọn ${product.task} làm sản phẩm chuẩn.`)
                    }
                  >
                    Đặt làm chuẩn
                  </Button>
                )}
                <Popconfirm
                  title="Xóa sản phẩm này?"
                  okText="Xóa"
                  cancelText="Đóng"
                  onConfirm={() => void run(`delete:${product.id}`, () => remove(`products?id=eq.${product.id}`), "Đã xóa sản phẩm.")}
                >
                  <Button size="small" danger>
                    Xóa
                  </Button>
                </Popconfirm>
              </Space>
            ),
          },
        ] as ColumnsType<CatalogProduct>)
      : []),
  ];

  return (
    <>
      <PageHead title={catalog.name} text={`Danh mục sản phẩm và hệ số quy đổi để giao công việc năm ${catalog.year}.`}>
        <Tag color={CATALOG_STATE[catalog.status].color} className="head-tag">
          {CATALOG_STATE[catalog.status].label}
        </Tag>
        {editable && (
          <Popconfirm
            title="Xóa bản nháp này?"
            description="Mọi nhóm và sản phẩm của bản nháp cũng bị xóa."
            okText="Xóa"
            cancelText="Đóng"
            onConfirm={() =>
              void run("delete", () => remove(`catalogs?id=eq.${catalog.id}`), `Đã xóa ${catalog.name}.`).then((ok) => ok && go("catalogs"))
            }
          >
            <Button danger loading={busy === "delete"}>
              Xóa bản nháp
            </Button>
          </Popconfirm>
        )}
        {editable && (
          <Popconfirm
            title="Trình danh mục để phê duyệt?"
            description="Sau khi trình, danh mục không sửa được cho tới khi được phê duyệt hoặc bị trả lại."
            okText="Trình"
            cancelText="Đóng"
            onConfirm={() => void run("submit", () => rpc("submit_catalog", { catalog: catalog.id }), `Đã trình ${catalog.name}.`)}
          >
            <Button type="primary" loading={busy === "submit"}>
              Trình phê duyệt
            </Button>
          </Popconfirm>
        )}
        {reviewing && (
          <>
            <Button onClick={() => setReturning(true)}>Trả lại</Button>
            <Popconfirm
              title="Phê duyệt danh mục?"
              description={`Công việc năm ${catalog.year} sẽ được giao theo danh mục này.`}
              okText="Phê duyệt"
              cancelText="Đóng"
              onConfirm={() => void run("approve", () => rpc("approve_catalog", { catalog: catalog.id }), `Đã phê duyệt ${catalog.name}.`)}
            >
              <Button type="primary" loading={busy === "approve"}>
                Phê duyệt
              </Button>
            </Popconfirm>
          </>
        )}
        <Button onClick={() => go("catalogs")}>Quay lại danh sách</Button>
      </PageHead>
      <div className="stack">
        {status}
        <Panel title="Trình tự lập và phê duyệt (khoản 2 Điều 13)">
          <Steps
            className="annual-steps"
            current={current}
            size="small"
            orientation={wide ? "horizontal" : "vertical"}
            titlePlacement={wide ? "vertical" : "horizontal"}
            items={steps}
          />
        </Panel>
        <Panel
          title="Khung điểm theo nhóm"
          extra={
            editable ? (
              <Button size="small" onClick={() => setGrouping(true)}>
                Sửa khung điểm
              </Button>
            ) : (
              <span className="muted">Sản phẩm chuẩn: {standard ? `${standard.task} (${number(standard.points, 1)} điểm)` : "chưa chọn"}</span>
            )
          }
        >
          {groups.length ? (
            <FactStrip
              columns={Math.max(groups.length, 3)}
              items={groups.map((group) => ({
                label: `Nhóm ${group.level}`,
                value: (
                  <>
                    <strong className="fact-number">Tối đa {number(group.max_points, 1)} điểm</strong>
                    <span className="fact-sub">{products.filter((product) => product.level === group.level).length} sản phẩm</span>
                  </>
                ),
              }))}
            />
          ) : (
            <span className="muted">Chưa có nhóm nào. Hãy nhập từ file Excel hoặc sửa khung điểm.</span>
          )}
        </Panel>
        <Panel
          title={`Sản phẩm (${products.length})`}
          extra={
            editable && (
              <Space wrap>
                <Button size="small" icon={<DownloadOutlined />} onClick={() => void template()}>
                  Tải file mẫu
                </Button>
                <Upload accept=".xlsx" showUploadList={false} beforeUpload={(file) => pick(file)}>
                  <Button size="small" icon={<UploadOutlined />}>
                    Nhập từ file Excel
                  </Button>
                </Upload>
                <Button size="small" type="primary" icon={<PlusOutlined />} disabled={!groups.length} onClick={() => setEditing("new")}>
                  Thêm sản phẩm
                </Button>
              </Space>
            )
          }
          flush
        >
          <Table
            rowKey="id"
            tableLayout="fixed"
            dataSource={products}
            columns={columns}
            pagination={false}
            locale={emptyText("Danh mục chưa có sản phẩm")}
            scroll={{ x: editable ? 1150 : 900 }}
          />
        </Panel>
        {reviews.length > 0 && (
          <Panel title="Lịch sử trình và phê duyệt">
            <Timeline
              className="history"
              items={reviews.map((review) => ({
                key: review.id,
                color: ACTIONS[review.action].color,
                children: (
                  <div className="history-item">
                    <div className="history-meta">
                      <span>{dateTime(review.acted_at)}</span>
                      <span>{nameOf(officials, review.acted_by)}</span>
                    </div>
                    <div>{review.reason ? `${ACTIONS[review.action].text}. Lý do: ${review.reason}` : `${ACTIONS[review.action].text}.`}</div>
                  </div>
                ),
              }))}
            />
          </Panel>
        )}
      </div>
      <ProductForm
        open={editing !== undefined}
        catalog={catalog.id}
        groups={groups}
        product={editing === "new" ? undefined : editing}
        standard={standard}
        onClose={() => setEditing(undefined)}
        onDone={() => {
          setEditing(undefined);
          loaded.reload();
        }}
      />
      <GroupsForm
        open={grouping}
        catalog={catalog.id}
        groups={groups}
        products={products}
        onClose={() => setGrouping(false)}
        onDone={() => {
          setGrouping(false);
          loaded.reload();
        }}
      />
      <CatalogImport
        catalog={catalog.id}
        name={parsed?.file}
        parsed={parsed?.data}
        onClose={() => setParsed(undefined)}
        onDone={() => {
          setParsed(undefined);
          loaded.reload();
        }}
      />
      <Modal
        title={`Trả lại ${catalog.name}`}
        open={returning}
        okText="Trả lại"
        cancelText="Đóng"
        confirmLoading={busy === "return"}
        onOk={() => form.submit()}
        onCancel={() => setReturning(false)}
      >
        <Form form={form} layout="vertical" onFinish={(values) => void sendBack(values)} requiredMark={false}>
          <Form.Item name="reason" label="Lý do trả lại" rules={[reasonRule(config.min_reason_length, "Lý do trả lại")]}>
            <Input.TextArea rows={4} showCount maxLength={4000} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
