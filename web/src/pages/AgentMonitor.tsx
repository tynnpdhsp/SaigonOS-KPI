// SPDX-License-Identifier: Apache-2.0
import { App, AutoComplete, Button, Skeleton, Switch, Table, Tag, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useState } from "react";
import { useDirectory } from "../app/directory";
import { nameOf } from "../app/people";
import type { PageProps } from "../app/routes";
import { allowedModel } from "../agent/agent";
import { FactStrip } from "../components/FactStrip";
import { LoadError } from "../components/LoadError";
import { PageHead } from "../components/PageHead";
import { Panel } from "../components/Panel";
import { Strip } from "../components/Strip";
import { emptyText } from "../components/tablePresets";
import { useLoad } from "../hooks/useLoad";
import { type AgentCall, agentCalls, agentSettings, keyStatus, setAgent, TESTED_MODELS, TOOL_LABELS } from "../services/agent";
import { dateTime, number, today } from "../utils/format";

const FEATURES = { assistant: "Trợ lý", catalog: "Lập danh mục" };
const MONTH = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit" });

function usd(value: number | null | undefined): string {
  return value === null || value === undefined ? "–" : `${value.toLocaleString("vi-VN", { minimumFractionDigits: 4, maximumFractionDigits: 4 })} USD`;
}

export function AgentMonitor(_: PageProps) {
  const { officials } = useDirectory();
  const { message } = App.useApp();
  const [model, setModel] = useState<string>();
  const [busy, setBusy] = useState<string>();
  const loaded = useLoad(async () => {
    const [settings, key, calls] = await Promise.all([agentSettings(), keyStatus(), agentCalls()]);
    return { settings, key, calls };
  }, []);

  if (loaded.error) {
    return <LoadError message={loaded.error} onRetry={loaded.reload} />;
  }
  if (loaded.data === undefined) {
    return <Skeleton active paragraph={{ rows: 10 }} />;
  }

  const { settings, key, calls } = loaded.data;
  const chosen = (model ?? settings.model).trim();
  const month = today().slice(0, 7);
  const thisMonth = calls.filter((call) => MONTH.format(new Date(call.called_at)) === month);
  const tokens = thisMonth.reduce((sum, call) => sum + (call.prompt_tokens ?? 0) + (call.completion_tokens ?? 0), 0);
  const cost = thisMonth.reduce((sum, call) => sum + (call.cost ?? 0), 0);

  async function save(enabled: boolean, next: string, done: string) {
    setBusy(enabled === settings.enabled ? "model" : "switch");
    try {
      await setAgent(enabled, next);
      message.success(done);
      setModel(undefined);
      loaded.reload();
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setBusy(undefined);
    }
  }

  const columns: ColumnsType<AgentCall> = [
    { title: "Thời điểm", dataIndex: "called_at", width: 125, render: (value: string) => dateTime(value) },
    { title: "Người gọi", dataIndex: "caller_id", width: 145, render: (value: number) => nameOf(officials, value) },
    { title: "Chức năng", dataIndex: "feature", width: 115, render: (value: AgentCall["feature"]) => FEATURES[value] },
    {
      title: "Model, nhà cung cấp",
      width: 215,
      render: (_, call) => (
        <Tooltip title={call.model}>
          <div className="cell-model">{call.model.split("/").pop()}</div>
          <div className="muted cell-sub">{call.provider ?? "–"}</div>
        </Tooltip>
      ),
    },
    {
      title: "Token, chi phí",
      width: 155,
      align: "right",
      render: (_, call) => (
        <>
          <div>
            {number(call.prompt_tokens, 0)} vào, {number(call.completion_tokens, 0)} ra
          </div>
          <div className="muted cell-sub">{usd(call.cost)}</div>
        </>
      ),
    },
    { title: "Thời gian", dataIndex: "duration_ms", width: 100, align: "right", render: (value: number) => `${number(value / 1000, 1)} giây` },
    {
      title: "Công cụ đã dùng",
      dataIndex: "tools",
      width: 160,
      render: (value: string[]) => (value.length ? value.map((tool) => TOOL_LABELS[tool] ?? tool).join(", ") : "–"),
    },
    {
      title: "Kết quả",
      width: 110,
      render: (_, call) =>
        call.status === "ok" ? (
          <Tag color="green">Thành công</Tag>
        ) : (
          <Tooltip title={call.error}>
            <Tag color="red">Lỗi</Tag>
          </Tooltip>
        ),
    },
  ];

  return (
    <>
      <PageHead title="Giám sát trợ lý AI" />
      <div className="stack">
        {!key.configured && (
          <Strip tone="warn">
            Máy chủ chưa có khóa của dịch vụ AI. Quản trị viên thêm dòng KPI_AI_KEY vào file .env của SaigonOS rồi chạy lại lệnh saigonos up.
          </Strip>
        )}
        <Panel title="Cài đặt cho cả cơ quan">
          <dl className="agent-settings">
            <div>
              <dt>Trợ lý AI</dt>
              <dd>
                <Switch
                  checked={settings.enabled}
                  loading={busy === "switch"}
                  onChange={(enabled) =>
                    void save(enabled, settings.model, enabled ? "Đã bật trợ lý AI cho cả cơ quan." : "Đã tắt trợ lý AI cho cả cơ quan.")
                  }
                  aria-label="Bật hoặc tắt trợ lý AI"
                />
                <span>{settings.enabled ? "Đang bật" : "Đang tắt, mọi nút của agent báo đang tắt"}</span>
              </dd>
            </div>
            <div>
              <dt>Model</dt>
              <dd>
                <div className="agent-model">
                  <AutoComplete
                    className="agent-model-input"
                    value={chosen}
                    onChange={(value: string) => setModel(value)}
                    options={TESTED_MODELS.map((item) => ({
                      value: item.value,
                      label: (
                        <div className="model-option">
                          <div>{item.value}</div>
                          <div className="muted model-note">{item.note}</div>
                        </div>
                      ),
                    }))}
                    aria-label="Model"
                  />
                  <Button
                    loading={busy === "model"}
                    disabled={chosen === settings.model || !allowedModel(chosen)}
                    onClick={() => void save(settings.enabled, chosen, `Đã đổi model thành ${chosen}.`)}
                  >
                    Lưu model
                  </Button>
                </div>
                {chosen !== settings.model && !allowedModel(chosen) && (
                  <span className="text-error">Tên model phải có dạng nhà phát triển/tên model và không có đuôi :free.</span>
                )}
              </dd>
            </div>
            {settings.updated_at && (
              <div>
                <dt>Đổi lần cuối</dt>
                <dd>
                  {nameOf(officials, settings.updated_by)}, {dateTime(settings.updated_at)}
                </dd>
              </div>
            )}
          </dl>
        </Panel>
        <Panel title={`Tháng ${month.slice(5)}/${month.slice(0, 4)}`}>
          <FactStrip
            columns={5}
            items={[
              { label: "Khóa dịch vụ AI", value: key.configured ? "Đã có trên máy chủ" : "Chưa có" },
              { label: "Số lời gọi", value: <strong className="fact-number">{number(thisMonth.length, 0)}</strong> },
              { label: "Số token", value: <strong className="fact-number">{number(tokens, 0)}</strong> },
              { label: "Chi phí", value: <strong className="fact-number">{usd(cost)}</strong> },
              {
                label: "Lời gọi lỗi",
                value: <strong className="fact-number">{number(thisMonth.filter((call) => call.status === "error").length, 0)}</strong>,
              },
            ]}
          />
          {key.configured && key.usage !== null && (
            <p className="muted agent-usage">
              Khóa đã dùng tổng cộng {usd(key.usage)}
              {key.limit !== null ? ` trên hạn mức ${usd(key.limit)}` : ", chưa đặt hạn mức trên OpenRouter"}.
            </p>
          )}
        </Panel>
        <Panel title={`Các lần gọi AI gần đây (${calls.length})`} flush>
          <Table
            rowKey="id"
            size="small"
            tableLayout="fixed"
            dataSource={calls}
            columns={columns}
            pagination={{ pageSize: 20, showSizeChanger: false }}
            locale={emptyText("Chưa có lần gọi AI nào")}
            scroll={{ x: 1100 }}
          />
        </Panel>
        <Strip>Bảng chỉ ghi thông tin của mỗi lần gọi. Nội dung câu hỏi, câu trả lời và dữ liệu gửi đi không được lưu.</Strip>
      </div>
    </>
  );
}
