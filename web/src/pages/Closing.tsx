// SPDX-License-Identifier: Apache-2.0
import { App, Button, Popconfirm, Progress, Skeleton, Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useState } from "react";
import { useDirectory } from "../app/directory";
import { nameOf } from "../app/people";
import type { PageProps } from "../app/routes";
import { FactStrip } from "../components/FactStrip";
import { LoadError } from "../components/LoadError";
import { PageHead } from "../components/PageHead";
import { Panel } from "../components/Panel";
import { PeriodSelect } from "../components/PeriodSelect";
import { Strip } from "../components/Strip";
import { useLiveVersion } from "../hooks/useLiveVersion";
import { useLoad } from "../hooks/useLoad";
import { useQueryParam } from "../hooks/useQueryParam";
import { pendingPeriod, periodName } from "../model/status";
import type { Blocker, Config, DashboardSummary, Period } from "../model/types";
import { get, rpc } from "../services/api";
import { missingDocuments, printMissingForms } from "../services/documents";
import { date, dateTime, number, points } from "../utils/format";

interface Stored extends Period {
  closed_at: string | null;
  closed_by: string | null;
  config_version_id: number | null;
}

const KINDS: Record<Blocker["kind"], { label: string; color: string }> = {
  running: { label: "Kỳ chưa kết thúc", color: "blue" },
  task: { label: "Công việc", color: "orange" },
  request: { label: "Đề xuất", color: "orange" },
  no_tasks: { label: "Chưa giao việc", color: "red" },
  form: { label: "Phiếu", color: "gold" },
};

export function Closing({ go }: PageProps) {
  const { periods, current, officials } = useDirectory();
  const { message } = App.useApp();
  const version = useLiveVersion();
  const [busy, setBusy] = useState(false);
  const [printing, setPrinting] = useState<{ done: number; total: number }>();
  const [periodParam, setPeriodParam] = useQueryParam("period");
  const fallback = pendingPeriod(periods, current);
  const periodId = periods.some((item) => item.id === Number(periodParam)) ? Number(periodParam) : fallback?.id;
  const loaded = useLoad(async () => {
    if (!periodId) {
      return undefined;
    }
    const [period] = await get<Stored[]>(`periods?id=eq.${periodId}`);
    if (!period) {
      return undefined;
    }
    const closed = period.status === "closed";
    const [blockers, summaries, configs, missing, printed] = await Promise.all([
      closed ? Promise.resolve([]) : get<Blocker[]>(`rpc/close_blockers?period=${periodId}`),
      get<DashboardSummary[]>(`rpc/dashboard_summary?period=${periodId}`),
      period.config_version_id ? get<Config[]>(`config_versions?id=eq.${period.config_version_id}`) : Promise.resolve([]),
      closed ? missingDocuments(periodId) : Promise.resolve([]),
      closed ? get<{ id: number }[]>(`result_documents?kind=eq.monthly&period_id=eq.${periodId}&select=id`) : Promise.resolve([]),
    ]);
    return { period, blockers, summary: summaries[0], config: configs[0], missing, printed: printed.length };
  }, [periodId, version]);

  if (loaded.error) {
    return <LoadError message={loaded.error} onRetry={loaded.reload} />;
  }
  const data = loaded.data;
  const period = data?.period;
  const unit = period?.kind === "quarter" ? "quý" : "tháng";
  const blockers = data?.blockers ?? [];

  async function close() {
    if (!period) {
      return;
    }
    setBusy(true);
    try {
      const count = await rpc<number>("close_period", { period: period.id });
      message.success(`Đã tổng hợp và khóa kết quả ${periodName(period).toLowerCase()} của ${count} công chức.`);
      await print();
      setTimeout(() => location.reload(), 1500);
    } catch (error) {
      message.error((error as Error).message);
      loaded.reload();
    } finally {
      setBusy(false);
    }
  }

  async function print() {
    if (!period) {
      return;
    }
    try {
      const printed = await printMissingForms(period.id, (done, total) => setPrinting({ done, total }));
      message.success(`Đã in ${printed} phiếu Mẫu 01 và lưu vào kho file.`);
    } catch (error) {
      message.warning(`Chưa in hết phiếu Mẫu 01: ${(error as Error).message}`);
    } finally {
      setPrinting(undefined);
      loaded.reload();
    }
  }

  const link = (blocker: Blocker): string | undefined => {
    if (blocker.kind === "task") {
      return `tasks/${blocker.item}`;
    }
    if (blocker.kind === "request") {
      return `requests/${blocker.item}`;
    }
    if (blocker.kind === "form" && blocker.official_id) {
      return `forms/${periodId}/${blocker.official_id}`;
    }
    return undefined;
  };

  const columns: ColumnsType<Blocker> = [
    {
      title: "Loại",
      key: "kind",
      width: 170,
      align: "center",
      render: (_, blocker) => <Tag color={KINDS[blocker.kind].color}>{KINDS[blocker.kind].label}</Tag>,
    },
    { title: "Việc còn thiếu", dataIndex: "message" },
    {
      title: "Thao tác",
      key: "open",
      width: 110,
      align: "center",
      render: (_, blocker) => {
        const target = link(blocker);
        return target ? (
          <Button size="small" onClick={() => go(target)}>
            Mở
          </Button>
        ) : null;
      },
    },
  ];

  return (
    <>
      <PageHead
        title={`Tổng hợp và khóa kết quả ${periods.at(-1)?.kind === "quarter" ? "quý" : "tháng"}`}
        text="Kết quả được khóa khi mọi công việc đã có quyết định và mọi phiếu đã được xác nhận. Sau đó trình duyệt in phiếu Mẫu 01 của từng công chức."
      >
        <PeriodSelect value={periodId} onChange={(id) => setPeriodParam(String(id))} />
      </PageHead>
      {!data || !period ? (
        <Skeleton active paragraph={{ rows: 6 }} />
      ) : (
        <div className="stack">
          <Panel title={periodName(period)}>
            <FactStrip
              items={[
                { label: "Thời gian", value: `${date(period.due_from)} – ${date(period.due_to)}` },
                {
                  label: "Trạng thái",
                  value: period.status === "closed" ? <Tag color="green">Đã tổng hợp và khóa</Tag> : <Tag color="blue">Đang mở</Tag>,
                },
                ...(period.closed_at
                  ? [
                      { label: "Lúc khóa", value: dateTime(period.closed_at) },
                      {
                        label: "Người tổng hợp",
                        value:
                          [...officials.values()].find((person) => person.user_id === period.closed_by)?.full_name ?? nameOf(officials, null),
                      },
                    ]
                  : []),
                {
                  label: "Công chức có điểm",
                  value: `${number(data.summary?.scored ?? 0, 0)}/${number(data.summary?.officials ?? 0, 0)} người`,
                },
                { label: period.status === "open" ? "Điểm trung bình tạm tính" : "Điểm trung bình", value: points(data.summary?.average) },
                ...(period.status === "closed"
                  ? [{ label: "Phiếu Mẫu 01 đã in", value: `${number(data.printed, 0)}/${number(data.printed + data.missing.length, 0)} phiếu` }]
                  : []),
                ...(period.closed_at && data.config
                  ? [{ label: "Cấu hình đã dùng", value: `Phiên bản ${data.config.id}: ${data.config.note}`, wide: true }]
                  : []),
              ]}
            />
            {printing ? (
              <div className="print-progress">
                <span>Đang in phiếu Mẫu 01 của từng công chức. Giữ trang này mở tới khi in xong.</span>
                <Progress
                  percent={Math.round((printing.done / printing.total) * 100)}
                  strokeColor="#047857"
                  format={() => `${printing.done}/${printing.total} phiếu`}
                />
              </div>
            ) : period.status === "closed" && data.missing.length > 0 ? (
              <Strip tone="warn">
                <div className="strip-row">
                  <span>Còn {data.missing.length} phiếu Mẫu 01 chưa in. Trình duyệt in từng phiếu theo kết quả hiện hành rồi lưu vào kho file.</span>
                  <Button type="primary" onClick={() => void print()}>
                    In tiếp {data.missing.length} phiếu
                  </Button>
                </div>
              </Strip>
            ) : period.status === "closed" ? (
              <Strip tone="ok">
                Điểm của {periodName(period).toLowerCase()} không thay đổi được nữa. Mỗi công chức đã nhận thông báo kết quả và tải được phiếu Mẫu 01 của
                mình.
              </Strip>
            ) : blockers.length === 0 ? (
              <Strip tone="ok">Đã đủ điều kiện tổng hợp và khóa kết quả {periodName(period).toLowerCase()}.</Strip>
            ) : (
              <Strip tone="warn">
                Còn {blockers.length} việc chưa xong. Kết quả chỉ được tổng hợp và khóa khi danh sách bên dưới trống.
              </Strip>
            )}
            {period.status === "open" && (
              <div className="form-actions">
                <Popconfirm
                  title={`Tổng hợp và khóa kết quả ${unit}?`}
                  description="Sau khi khóa, kết quả của kỳ không sửa được nữa. Trình duyệt in phiếu Mẫu 01 của từng công chức ngay sau đó."
                  okText="Tổng hợp và khóa"
                  cancelText="Không"
                  onConfirm={close}
                  disabled={blockers.length > 0}
                >
                  <Button type="primary" loading={busy} disabled={blockers.length > 0}>
                    Tổng hợp và khóa kết quả {unit}
                  </Button>
                </Popconfirm>
                <Button onClick={() => go(`dashboard?period=${period.id}`)}>Xem bảng điều khiển</Button>
              </div>
            )}
          </Panel>
          {period.status === "open" && blockers.length > 0 && (
            <Panel title={`Việc còn thiếu (${blockers.length})`} flush>
              <Table
                rowKey={(blocker) => `${blocker.kind}:${blocker.official_id}:${blocker.item}`}
                dataSource={blockers}
                columns={columns}
                pagination={blockers.length > 20 ? { pageSize: 20, showSizeChanger: false } : false}
                scroll={{ x: 760 }}
              />
            </Panel>
          )}
        </div>
      )}
    </>
  );
}
