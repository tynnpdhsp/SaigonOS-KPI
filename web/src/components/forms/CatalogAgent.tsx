// SPDX-License-Identifier: Apache-2.0
import { CheckOutlined, UploadOutlined } from "@ant-design/icons";
import { App, Button, Modal, Popconfirm, Space, Spin, Table, Tag, Tooltip, Upload } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useEffect, useState } from "react";
import { useDirectory } from "../../app/directory";
import type { DraftProduct } from "../../agent/catalogDraft";
import {
  type AgentProposal,
  type AgentSettings,
  agentSettings,
  applyProposal,
  draftCatalog,
  type KeyStatus,
  keyStatus,
  previewRegister,
  proposal as loadProposal,
  type RegisterPreview,
} from "../../services/agent";
import { number } from "../../utils/format";
import { AnswerText } from "../AssistantPanel";
import { Strip } from "../Strip";

interface Props {
  open: boolean;
  catalog: { id: number; year: number; name: string };
  hasContent: boolean;
  onClose: () => void;
  onDone: () => void;
}

function progress(tools: string[], year: number): string {
  if (tools.includes("luu_de_xuat_danh_muc")) {
    return "Agent gửi đề xuất, ứng dụng kiểm tra đủ văn bản, khoảng điểm và sản phẩm chuẩn";
  }
  if (tools.includes("danh_muc_san_pham")) {
    return `Agent tra danh mục năm ${year - 1}`;
  }
  return "Agent viết câu trả lời";
}

export function CatalogAgent({ open, catalog, hasContent, onClose, onDone }: Props) {
  const directory = useDirectory();
  const { message } = App.useApp();
  const [settings, setSettings] = useState<AgentSettings>();
  const [status, setStatus] = useState<KeyStatus>();
  const [register, setRegister] = useState<RegisterPreview & { file: string }>();
  const [steps, setSteps] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ proposal: AgentProposal; answer: string }>();
  const [error, setError] = useState<string>();
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setRegister(undefined);
    setResult(undefined);
    setError(undefined);
    setSteps([]);
    Promise.all([agentSettings(), keyStatus()])
      .then(([loaded, key]) => {
        setSettings(loaded);
        setStatus(key);
      })
      .catch((reason: Error) => setError(reason.message));
  }, [open]);

  const ready = settings?.enabled === true && status?.configured === true;

  async function pick(file: File) {
    setError(undefined);
    setResult(undefined);
    try {
      setRegister({ ...(await previewRegister(directory, file)), file: file.name });
    } catch (reason) {
      setRegister(undefined);
      setError((reason as Error).message);
    }
    return false;
  }

  async function run() {
    if (!register || !settings) {
      return;
    }
    setRunning(true);
    setError(undefined);
    setSteps([`Agent đọc ${register.rows.length} văn bản của sổ`]);
    try {
      const drafted = await draftCatalog(directory, settings, catalog, register, (step) =>
        setSteps((lines) => [...lines, progress(step.tools, catalog.year)]),
      );
      const saved = await loadProposal(drafted.proposal);
      if (!saved) {
        throw new Error("Không đọc được đề xuất vừa lưu.");
      }
      setResult({ proposal: saved, answer: drafted.answer });
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setRunning(false);
    }
  }

  async function apply() {
    if (!result) {
      return;
    }
    setApplying(true);
    try {
      const count = await applyProposal(result.proposal.id);
      message.success(`Đã đưa ${count} sản phẩm của đề xuất vào ${catalog.name}.`);
      onDone();
    } catch (reason) {
      message.error((reason as Error).message);
    } finally {
      setApplying(false);
    }
  }

  const content = result?.proposal.content;
  const standard = content?.products.find((product) => product.is_standard);
  const columns: ColumnsType<DraftProduct> = [
    { title: "Nhóm", dataIndex: "level", width: 72, align: "center" },
    {
      title: "Nhiệm vụ",
      render: (_, product) => (
        <>
          <div>{product.task}</div>
          {product.detail && <div className="muted cell-sub">{product.detail}</div>}
          {product.is_standard && <Tag className="cell-tag">Sản phẩm chuẩn</Tag>}
        </>
      ),
    },
    { title: "Sản phẩm đầu ra", dataIndex: "output", width: 150 },
    {
      title: "Điểm 4 tiêu chí",
      width: 150,
      render: (_, product) => (
        <Tooltip title="Mức độ khó, quy trình và thời gian, phạm vi phối hợp, phạm vi áp dụng">
          {[product.difficulty, product.process, product.coordination, product.scope].map((value) => number(value, 1)).join(" + ")}
        </Tooltip>
      ),
    },
    { title: "Điểm", dataIndex: "points", width: 80, align: "center", render: (value: number) => number(value, 1) },
    {
      title: "Hệ số",
      width: 80,
      align: "center",
      render: (_, product) => (standard ? number(Math.round((product.points / standard.points) * 10) / 10, 1) : "–"),
    },
    { title: "Tần suất", dataIndex: "frequency", width: 170 },
    {
      title: "Số văn bản",
      width: 110,
      align: "center",
      render: (_, product) => <Tooltip title={`Dòng ${product.rows.join(", ")} của sổ`}>{product.rows.length}</Tooltip>,
    },
  ];

  return (
    <Modal
      title={`Lập danh mục nháp bằng agent cho ${catalog.name}`}
      open={open}
      onCancel={onClose}
      width={1160}
      footer={
        <Space wrap>
          <Button onClick={onClose}>Đóng</Button>
          {!result && (
            <Button type="primary" disabled={!ready || !register} loading={running} onClick={() => void run()}>
              Lập đề xuất
            </Button>
          )}
          {result && (
            <Popconfirm
              title="Đưa đề xuất vào danh mục nháp?"
              description={hasContent ? "Mọi nhóm và sản phẩm đang có của bản nháp sẽ được thay bằng đề xuất này." : "Bạn vẫn sửa được từng sản phẩm sau đó."}
              okText="Đưa vào"
              cancelText="Đóng"
              onConfirm={() => void apply()}
            >
              <Button type="primary" loading={applying}>
                Đưa vào danh mục nháp
              </Button>
            </Popconfirm>
          )}
        </Space>
      }
    >
      <div className="stack">
        {settings && !settings.enabled && <Strip tone="warn">Agent đang tắt cho cả cơ quan.</Strip>}
        {settings?.enabled && status && !status.configured && (
          <Strip tone="warn">Máy chủ chưa được cài đặt khóa của dịch vụ AI nên agent chưa dùng được.</Strip>
        )}
        {!result && (
          <>
            <p className="agent-intro">
              Chọn file Excel của sổ văn bản đi 12 tháng trước. Agent gom văn bản theo công việc, chia nhóm và chấm điểm theo sổ tay của Bộ Nội vụ. Bạn xem
              lại đề xuất rồi mới đưa vào bản nháp.
            </p>
            <Upload accept=".xlsx" showUploadList={false} beforeUpload={(file) => pick(file)} disabled={running}>
              <Button icon={<UploadOutlined />} disabled={running}>
                {register ? "Chọn file khác" : "Chọn file sổ đăng ký văn bản đi"}
              </Button>
            </Upload>
            {register && (
              <Strip>
                File có {register.rows.length} văn bản. Agent chỉ đọc tên và ký hiệu văn bản, họ tên người đã được che.
              </Strip>
            )}
          </>
        )}
        {(running || (steps.length > 0 && !result)) && (
          <div className="agent-steps">
            {steps.map((line, index) => (
              <div key={index}>
                {running && index === steps.length - 1 ? <Spin size="small" /> : <CheckOutlined className="step-done" />} {line}
              </div>
            ))}
          </div>
        )}
        {error && <Strip tone="error">{error}</Strip>}
        {result && content && (
          <>
            <Strip tone="ok">
              <AnswerText text={result.answer} />
            </Strip>
            <p className="muted">
              Đề xuất số {result.proposal.id}: {content.products.length} sản phẩm trong {content.groups.length} nhóm, lập từ {content.source_rows} văn bản của sổ.
              Khung điểm theo sổ tay: {content.groups.map((group) => `Nhóm ${group.level} tối đa ${group.max_points}`).join(", ")}.
            </p>
            <Table
              rowKey={(product) => `${product.level}-${product.task}`}
              size="small"
              tableLayout="fixed"
              dataSource={content.products}
              columns={columns}
              pagination={false}
              scroll={{ x: 1080, y: 440 }}
            />
          </>
        )}
      </div>
    </Modal>
  );
}
