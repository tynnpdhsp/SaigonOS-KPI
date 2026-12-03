// SPDX-License-Identifier: Apache-2.0
import { DownloadOutlined } from "@ant-design/icons";
import { App, Button, Input, InputNumber, Popconfirm, Radio, Skeleton, Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import { type ReactNode, useEffect, useState } from "react";
import { useDirectory } from "../app/directory";
import { evaluatorOf, nameOf } from "../app/people";
import { useLoad } from "../hooks/useLoad";
import { ended, FORM_STATE, formStateOf, LEVELS, levelOf, periodLong, periodName, STATUS } from "../model/status";
import type {
  Assignment,
  Criterion,
  GeneralScore,
  LeaderAssessment,
  MonthlyForm,
  Official,
  Period,
  ResultDocument,
  ResultRevision,
  Score,
  Section,
  WorkRequest,
} from "../model/types";
import { DOCUMENT_FIELDS } from "../services/annual";
import { get, patch, post } from "../services/api";
import { download } from "../services/files";
import { date, dateTime, number, percent, points, today } from "../utils/format";
import { FactStrip } from "./FactStrip";
import { LoadError } from "./LoadError";
import { Panel } from "./Panel";
import { Strip } from "./Strip";

export type FormMode = "self" | "review" | "view";

interface Props {
  period: Period;
  official: Official;
  mode: FormMode;
  go: (path: string) => void;
}

interface Loaded {
  form: MonthlyForm | undefined;
  scores: GeneralScore[];
  criteria: Criterion[];
  sections: Section[];
  result: Score | undefined;
  assessment: LeaderAssessment | undefined;
  tasks: Pick<Assignment, "id" | "stage" | "title">[];
  requests: Pick<WorkRequest, "id" | "title">[];
  revision: ResultRevision | undefined;
  document: ResultDocument | undefined;
}

interface Draft {
  self: Record<string, number | null>;
  confirmed: Record<string, number | null>;
  reasons: Record<string, string>;
  strengths: string;
  weaknesses: string;
  comment: string;
  organizing: "full" | "reduced";
  organizingReason: string;
  unity: "full" | "reduced";
  unityReason: string;
}

type Row =
  | { kind: "section"; key: string; label: string; title: string; max: number; codes: string[] }
  | { kind: "criterion"; key: string; label: string; title: string; max: number }
  | { kind: "total"; key: string; max: number };

const ORGANIZING = {
  full: "Đơn vị hoàn thành đầy đủ các nhiệm vụ theo kế hoạch đúng thời hạn, bảo đảm chất lượng, có sáng kiến hoặc giải pháp tổ chức thực hiện hiệu quả",
  reduced: "Trong kỳ đánh giá có tồn tại, hạn chế, chậm trễ kéo dài trong việc thực hiện chương trình, kế hoạch công tác được giao",
};

const UNITY = {
  full: "Đơn vị duy trì được môi trường làm việc đoàn kết, phối hợp hiệu quả giữa các cá nhân, bộ phận",
  reduced: "Trong kỳ đánh giá phát sinh phản ánh, khiếu nại, kiến nghị về mâu thuẫn, mất đoàn kết nội bộ kéo dài",
};

function initial(data: Loaded): Draft {
  const self: Record<string, number | null> = {};
  const confirmed: Record<string, number | null> = {};
  const reasons: Record<string, string> = {};
  for (const criterion of data.criteria) {
    const score = data.scores.find((item) => item.criterion === criterion.code);
    self[criterion.code] = score?.self_score ?? null;
    confirmed[criterion.code] = score?.confirmed_score ?? score?.self_score ?? null;
    reasons[criterion.code] = score?.adjust_reason ?? "";
  }
  return {
    self,
    confirmed,
    reasons,
    strengths: data.form?.strengths ?? "",
    weaknesses: data.form?.weaknesses ?? "",
    comment: data.form?.reviewer_comment ?? "",
    organizing: data.assessment?.organizing ?? "full",
    organizingReason: data.assessment?.organizing_reason ?? "",
    unity: data.assessment?.unity ?? "full",
    unityReason: data.assessment?.unity_reason ?? "",
  };
}

function rowsOf(criteria: Criterion[], sections: Section[]): Row[] {
  const rows: Row[] = [];
  for (const section of sections) {
    const own = criteria.filter((criterion) => criterion.section === section.code);
    rows.push({
      kind: "section",
      key: section.code,
      label: section.code,
      title: section.title,
      max: own.reduce((sum, criterion) => sum + criterion.max_points, 0),
      codes: own.map((criterion) => criterion.code),
    });
    own.forEach((criterion, index) =>
      rows.push({ kind: "criterion", key: criterion.code, label: String(index + 1), title: criterion.title, max: criterion.max_points }),
    );
  }
  rows.push({ kind: "total", key: "total", max: criteria.reduce((sum, criterion) => sum + criterion.max_points, 0) });
  return rows;
}

function sum(values: Record<string, number | null>, codes: string[]): number | null {
  const picked = codes.map((code) => values[code] ?? null);
  return picked.every((value) => value === null) ? null : picked.reduce<number>((total, value) => total + (value ?? 0), 0);
}

export function FormSheet({ period, official, mode, go }: Props) {
  const { me, officials, units, config } = useDirectory();
  const { message } = App.useApp();
  const [draft, setDraft] = useState<Draft>();
  const [busy, setBusy] = useState<string>();
  const loaded = useLoad(async (): Promise<Loaded> => {
    const filter = `period_id=eq.${period.id}&official_id=eq.${official.id}`;
    const [forms, scores, criteria, sections, results, assessments, tasks, requests, revisions, documents] = await Promise.all([
      get<MonthlyForm[]>(`monthly_forms?${filter}`),
      get<GeneralScore[]>(`general_scores?${filter}`),
      get<Criterion[]>("general_criteria?order=code"),
      get<Section[]>("general_sections?order=code"),
      get<Score[]>(`rpc/period_scores?period=${period.id}`),
      official.role === "staff" ? Promise.resolve([]) : get<LeaderAssessment[]>(`leader_assessments?${filter}`),
      get<Pick<Assignment, "id" | "stage" | "title">[]>(`assignments?select=id,stage,title&${filter}&order=id`),
      get<Pick<WorkRequest, "id" | "title">[]>(`work_requests?select=id,title&${filter}&status=eq.pending&order=id`),
      period.status === "closed"
        ? get<ResultRevision[]>(`result_revisions?${filter}&order=version.desc&limit=1`)
        : Promise.resolve([]),
      period.status === "closed"
        ? get<ResultDocument[]>(`result_documents?kind=eq.monthly&${filter}&order=version.desc&limit=1&${DOCUMENT_FIELDS}`)
        : Promise.resolve([]),
    ]);
    return {
      form: forms[0],
      scores,
      criteria,
      sections,
      result: results.find((row) => row.official_id === official.id),
      assessment: assessments[0],
      tasks,
      requests,
      revision: revisions[0],
      document: documents[0],
    };
  }, [period.id, official.id]);

  useEffect(() => {
    if (loaded.data) {
      setDraft(initial(loaded.data));
    }
  }, [loaded.data]);

  if (loaded.error) {
    return <LoadError message={loaded.error} onRetry={loaded.reload} />;
  }
  if (!loaded.data || !draft) {
    return <Skeleton active paragraph={{ rows: 10 }} />;
  }

  const data = loaded.data;
  const state = formStateOf(data.form);
  const open = period.status === "open";
  const day = today();
  const over = ended(period, day);
  const leader = official.role !== "staff";
  const evaluator = evaluatorOf(official, officials, units);
  const evaluatorName = evaluator?.full_name ?? "người đánh giá";
  const editingSelf = mode === "self" && open && (state === "none" || state === "draft");
  const reviewing = mode === "review" && open && state !== "confirmed";
  const confirming = reviewing && state === "sent";
  const codes = data.criteria.map((criterion) => criterion.code);
  const revision = data.revision;
  const generalNow = revision ? revision.general_points : sum(confirming || state === "confirmed" ? draft.confirmed : draft.self, codes);
  const result = data.result?.result_points ?? null;
  const total = generalNow !== null && result !== null ? generalNow + result : null;
  const level = revision ? LEVELS[revision.score_level] : levelOf(total, config);
  const waiting = data.tasks.filter((task) => task.stage === "draft" || task.stage === "submitted" || task.stage === "unable");
  const unfinished = data.tasks.filter((task) => task.stage === "open").length;
  const rows = rowsOf(data.criteria, data.sections);
  const changed = (code: string) => (draft.confirmed[code] ?? null) !== (draft.self[code] ?? null);

  function update(patchDraft: Partial<Draft>) {
    setDraft((current) => (current ? { ...current, ...patchDraft } : current));
  }

  async function run(key: string, action: () => Promise<void>, done: string) {
    setBusy(key);
    try {
      await action();
      message.success(done);
      loaded.reload();
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setBusy(undefined);
    }
  }

  const filter = `period_id=eq.${period.id}&official_id=eq.${official.id}`;

  async function saveSelf() {
    const filled = (code: string) => draft!.self[code] !== null && draft!.self[code] !== undefined;
    const cleared = data.scores.filter((score) => !filled(score.criterion)).map((score) => score.criterion);
    if (cleared.length > 0) {
      throw new Error(`Tiêu chí ${cleared.join(", ")} đã có điểm tự chấm, hãy nhập lại điểm thay vì để trống`);
    }
    const texts = { strengths: draft!.strengths.trim() || null, weaknesses: draft!.weaknesses.trim() || null };
    if (data.form) {
      await patch(`monthly_forms?${filter}`, texts);
    } else {
      await post("monthly_forms", { period_id: period.id, official_id: official.id, ...texts });
    }
    const fresh = codes.filter((code) => filled(code) && !data.scores.some((score) => score.criterion === code));
    if (fresh.length > 0) {
      await post(
        "general_scores",
        fresh.map((code) => ({ period_id: period.id, official_id: official.id, criterion: code, self_score: draft!.self[code] })),
      );
    }
    for (const score of data.scores) {
      if (draft!.self[score.criterion] !== score.self_score) {
        await patch(`general_scores?${filter}&criterion=eq.${score.criterion}`, { self_score: draft!.self[score.criterion] });
      }
    }
  }

  async function send() {
    const missing = codes.filter((code) => draft!.self[code] === null || draft!.self[code] === undefined).length;
    if (missing > 0) {
      throw new Error(`Còn ${missing} mục tiêu chí chung chưa tự chấm`);
    }
    if (!draft!.strengths.trim() || !draft!.weaknesses.trim()) {
      throw new Error("Phiếu phải ghi ưu điểm và hạn chế, khuyết điểm trước khi gửi");
    }
    await saveSelf();
    await patch(`monthly_forms?${filter}`, { submitted_at: new Date().toISOString() });
  }

  async function saveReview(final: boolean) {
    if (leader) {
      const assessment = {
        organizing: draft!.organizing,
        organizing_reason: draft!.organizing === "reduced" ? draft!.organizingReason.trim() : null,
        unity: draft!.unity,
        unity_reason: draft!.unity === "reduced" ? draft!.unityReason.trim() : null,
      };
      const stored = data.assessment;
      if (!stored) {
        await post("leader_assessments", { period_id: period.id, official_id: official.id, ...assessment });
      } else if (
        stored.organizing !== assessment.organizing ||
        (stored.organizing_reason ?? null) !== assessment.organizing_reason ||
        stored.unity !== assessment.unity ||
        (stored.unity_reason ?? null) !== assessment.unity_reason
      ) {
        await patch(`leader_assessments?${filter}`, assessment);
      }
    }
    if (state !== "sent") {
      return;
    }
    for (const code of codes) {
      const stored = data.scores.find((item) => item.criterion === code);
      const value = draft!.confirmed[code] ?? stored?.self_score ?? null;
      const reason = changed(code) ? draft!.reasons[code]!.trim() : null;
      if (stored && (value !== stored.confirmed_score || reason !== stored.adjust_reason)) {
        await patch(`general_scores?${filter}&criterion=eq.${code}`, { confirmed_score: value, adjust_reason: reason });
      }
    }
    await patch(`monthly_forms?${filter}`, {
      reviewer_comment: draft!.comment.trim() || null,
      ...(final ? { confirmed_at: new Date().toISOString() } : {}),
    });
  }

  const scoreInput = (value: number | null, max: number, onChange: (next: number | null) => void, label: string) => (
    <InputNumber
      value={value}
      min={0}
      max={max}
      step={0.5}
      precision={1}
      decimalSeparator=","
      onChange={(next) => onChange(next === null ? null : Number(next))}
      style={{ width: 96 }}
      aria-label={label}
    />
  );

  const columns: ColumnsType<Row> = [
    { title: "TT", key: "label", width: 56, align: "center", render: (_, row) => (row.kind === "total" ? "" : row.label) },
    {
      title: "Tiêu chí chấm điểm",
      key: "title",
      render: (_, row) => (row.kind === "total" ? <strong>Tổng cộng</strong> : row.kind === "section" ? <strong>{row.title}</strong> : row.title),
    },
    { title: "Điểm tối đa", key: "max", width: 115, align: "center", render: (_, row) => (row.kind === "criterion" ? number(row.max, 1) : <strong>{number(row.max, 1)}</strong>) },
    {
      title: "Điểm do cá nhân tự chấm",
      key: "self",
      width: 215,
      align: "center",
      render: (_, row) => {
        if (row.kind === "criterion") {
          return editingSelf
            ? scoreInput(draft.self[row.key] ?? null, row.max, (next) => update({ self: { ...draft.self, [row.key]: next } }), `Tự chấm ${row.key}`)
            : number(draft.self[row.key] ?? null, 1);
        }
        const value = sum(draft.self, row.kind === "section" ? row.codes : codes);
        return row.kind === "total" ? <strong>{number(value, 1)}</strong> : <span className="muted">{number(value, 1)}</span>;
      },
    },
  ];
  if (mode !== "self" ? state === "sent" || state === "confirmed" : state === "confirmed") {
    columns.push({
      title: "Điểm xác nhận",
      key: "confirmed",
      width: 140,
      align: "center",
      render: (_, row) => {
        if (row.kind === "criterion") {
          if (confirming) {
            return scoreInput(
              draft.confirmed[row.key] ?? null,
              row.max,
              (next) => update({ confirmed: { ...draft.confirmed, [row.key]: next } }),
              `Xác nhận ${row.key}`,
            );
          }
          return <span className={changed(row.key) ? "late" : undefined}>{number(draft.confirmed[row.key] ?? null, 1)}</span>;
        }
        const value = sum(draft.confirmed, row.kind === "section" ? row.codes : codes);
        return row.kind === "total" ? <strong>{number(value, 1)}</strong> : <span className="muted">{number(value, 1)}</span>;
      },
    });
  }
  let situation: ReactNode;
  const fileButton = data.document && (
    <Button icon={<DownloadOutlined />} onClick={() => void download(data.document!.file_id)}>
      Tải phiếu Mẫu 01{data.document.version > 1 ? ` bản ${data.document.version}` : ""}
    </Button>
  );
  if (!open && revision) {
    situation = (
      <Strip tone="ok">
        <div className="strip-row">
          <span>
            Kết quả {periodName(period).toLowerCase()} đã được tổng hợp và khóa. Ngày {date(revision.decided_at)},{" "}
            {nameOf(officials, revision.decided_by)} giải quyết{" "}
            <a onClick={() => go(`appeals/${revision.appeal_id}`)}>kiến nghị số {revision.appeal_id}</a> và ghi kết quả bản{" "}
            {revision.version}. Mục II dưới đây theo bản này.
          </span>
          {fileButton}
        </div>
      </Strip>
    );
  } else if (!open) {
    situation = (
      <Strip tone="ok">
        <div className="strip-row">
          <span>Kết quả {periodName(period).toLowerCase()} đã được tổng hợp và khóa. Phiếu chỉ còn để xem.</span>
          {fileButton}
        </div>
      </Strip>
    );
  } else if (state === "confirmed") {
    situation = (
      <Strip tone="ok">
        {nameOf(officials, data.form!.confirmed_by)} đã xác nhận phiếu lúc {dateTime(data.form!.confirmed_at!)}.
      </Strip>
    );
  } else if (state === "sent") {
    situation = (
      <Strip>
        Phiếu đã gửi lúc {dateTime(data.form!.submitted_at!)}, đang chờ {mode === "review" ? "bạn" : evaluatorName} xác nhận.
      </Strip>
    );
  } else if (mode === "self") {
    situation = (
      <Strip>
        Tự chấm 10 tiêu chí chung, ghi ưu điểm và hạn chế, khuyết điểm rồi gửi cho {evaluatorName}.
      </Strip>
    );
  } else {
    situation = <Strip tone="warn">{official.full_name} chưa gửi phiếu.</Strip>;
  }
  const appealLink =
    !open && mode === "self" && data.result?.total !== null && data.result?.total !== undefined ? (
      <Strip>
        Chưa đồng ý với kết quả của kỳ này thì bạn{" "}
        <a onClick={() => go(`my-appeals?subject=p:${period.id}`)}>gửi kiến nghị</a> tới {evaluatorName}.
      </Strip>
    ) : undefined;

  const notes: ReactNode[] = [];
  if (confirming) {
    if (!over) {
      notes.push(<li key="over">Kỳ chưa kết thúc. Phiếu xác nhận được sau ngày {date(period.due_to)}.</li>);
    }
    for (const task of waiting) {
      notes.push(
        <li key={`task-${task.id}`}>
          <a onClick={() => go(`tasks/${task.id}`)}>Công việc số {task.id}</a> {STATUS[task.stage === "submitted" ? "waiting" : task.stage === "unable" ? "unable" : "draft"].label.toLowerCase()}: {task.title}
        </li>,
      );
    }
    for (const request of data.requests) {
      notes.push(
        <li key={`request-${request.id}`}>
          <a onClick={() => go(`requests/${request.id}`)}>Đề xuất số {request.id}</a> chưa được duyệt: {request.title}
        </li>,
      );
    }
  }

  return (
    <div className="stack">
      {situation}
      {appealLink}
      <Panel
        title={
          <span>
            Phiếu theo dõi, đánh giá công chức <Tag color={FORM_STATE[state].color}>{FORM_STATE[state].label}</Tag>
          </span>
        }
        extra={<span className="muted">Mẫu số 01, Phụ lục II Nghị định 335/2025/NĐ-CP</span>}
      >
        <FactStrip
          items={[
            { label: "Kỳ theo dõi, đánh giá", value: periodLong(period) },
            { label: "Họ và tên", value: official.full_name },
            { label: "Chức vụ, chức danh", value: official.title },
            { label: "Đơn vị công tác", value: units.get(official.unit_id)?.name ?? "" },
          ]}
        />
        <div className="block-title">I. Kết quả theo dõi, đánh giá theo tiêu chí chung</div>
        <Table
          className="form-table"
          rowKey="key"
          dataSource={rows}
          columns={columns}
          pagination={false}
          size="middle"
          scroll={{ x: 900 }}
          rowClassName={(row) => (row.kind === "criterion" ? "" : "form-group-row")}
        />
        {(state === "sent" || state === "confirmed") && codes.some(changed) && (
          <div className="form-reasons">
            <div className="form-label">Lý do sửa điểm tự chấm</div>
            {data.criteria
              .filter((criterion) => changed(criterion.code))
              .map((criterion) => (
                <div className="form-reason" key={criterion.code}>
                  <span className="muted nowrap">
                    Tiêu chí {criterion.code}: {number(draft.self[criterion.code] ?? null, 1)} thành {number(draft.confirmed[criterion.code] ?? null, 1)} điểm
                  </span>
                  {confirming ? (
                    <Input.TextArea
                      value={draft.reasons[criterion.code]}
                      onChange={(event) => update({ reasons: { ...draft.reasons, [criterion.code]: event.target.value } })}
                      autoSize={{ minRows: 2 }}
                      maxLength={1000}
                      placeholder={`Ít nhất ${config.min_reason_length} ký tự`}
                      aria-label={`Lý do sửa điểm tiêu chí ${criterion.code}`}
                    />
                  ) : (
                    <span className="form-text">{draft.reasons[criterion.code]}</span>
                  )}
                </div>
              ))}
          </div>
        )}
        <div className="block-title">II. Tổng hợp kết quả theo dõi, đánh giá công chức</div>
        <FactStrip
          columns={3}
          items={[
            { label: "1. Điểm tiêu chí chung", value: <span className="fact-number">{points(generalNow)}</span> },
            {
              label: "2. Điểm tiêu chí kết quả thực hiện nhiệm vụ",
              value: (
                <>
                  <span className="fact-number">{points(result)}</span>
                  <span className="fact-sub">
                    a {percent(data.result?.a ?? null)}, b {percent(data.result?.b ?? null)}, c {percent(data.result?.c ?? null)}
                    {leader && (
                      <>
                        , d {percent(data.result?.d ?? null)}, đ {percent(data.result?.dd ?? null)}, e {percent(data.result?.e ?? null)}
                      </>
                    )}
                  </span>
                </>
              ),
            },
            {
              label: "3. Tổng điểm theo dõi, đánh giá công chức",
              value: (
                <>
                  <span className="fact-line">
                    <strong className="fact-number">{points(total)}</strong>
                    {level && <Tag color={level.color}>{level.label}</Tag>}
                  </span>
                  {open && <span className="fact-sub">tạm tính, kỳ chưa tổng hợp và khóa</span>}
                </>
              ),
            },
          ]}
        />
        <p className="muted form-note">
          Mức ghi dưới tổng điểm là mức tương ứng với điểm của kỳ theo Điều 20, chưa phải kết quả xếp loại. Xếp loại chất lượng chỉ thực
          hiện theo năm.
        </p>
        <div className="form-texts">
          <label>
            <span className="form-label">4. Ưu điểm</span>
            {editingSelf ? (
              <Input.TextArea
                value={draft.strengths}
                onChange={(event) => update({ strengths: event.target.value })}
                autoSize={{ minRows: 3 }}
                maxLength={4000}
              />
            ) : (
              <span className="form-text">{draft.strengths || "–"}</span>
            )}
          </label>
          <label>
            <span className="form-label">5. Hạn chế, khuyết điểm</span>
            {editingSelf ? (
              <Input.TextArea
                value={draft.weaknesses}
                onChange={(event) => update({ weaknesses: event.target.value })}
                autoSize={{ minRows: 3 }}
                maxLength={4000}
              />
            ) : (
              <span className="form-text">{draft.weaknesses || "–"}</span>
            )}
          </label>
          <label>
            <span className="form-label">6. Ý kiến nhận xét của cấp có thẩm quyền theo dõi, đánh giá</span>
            {confirming ? (
              <Input.TextArea
                value={draft.comment}
                onChange={(event) => update({ comment: event.target.value })}
                autoSize={{ minRows: 3 }}
                maxLength={4000}
              />
            ) : (
              <span className="form-text">{draft.comment || "–"}</span>
            )}
          </label>
        </div>
      </Panel>
      {leader && (
        <Panel title="Tiêu chí riêng của người đứng đầu, cấp phó" extra={<span className="muted">Khoản 3, khoản 4 Điều 15</span>}>
          <div className="form-criterion first">
            <div className="form-label">d. Kết quả hoạt động của cơ quan, đơn vị được giao phụ trách</div>
            {data.result?.d === null || data.result?.d === undefined ? (
              <span className="muted">Chưa tính được, còn người trong phạm vi chưa có điểm.</span>
            ) : (
              <span className="form-text">
                {number(data.result.d * 100, 0)}%: {data.result.d >= 1 ? `mọi công chức thuộc phạm vi đạt từ ${config.pass_from} điểm` : `có công chức thuộc phạm vi dưới ${config.pass_from} điểm`}.
                Ứng dụng tự tính.
              </span>
            )}
          </div>
          {(
            [
              ["organizing", "đ. Khả năng tổ chức triển khai thực hiện nhiệm vụ", ORGANIZING, "organizingReason", "organizing_reason"],
              ["unity", "e. Năng lực tập hợp, đoàn kết công chức thuộc phạm vi quản lý", UNITY, "unityReason", "unity_reason"],
            ] as const
          ).map(([field, title, texts, reasonField, storedReason]) => (
            <div className="form-criterion" key={field}>
              <div className="form-label">{title}</div>
              {reviewing ? (
                <>
                  <Radio.Group
                    value={draft[field]}
                    onChange={(event) => update({ [field]: event.target.value } as Partial<Draft>)}
                    className="form-choices"
                  >
                    <Radio value="full">100%: {texts.full}</Radio>
                    <Radio value="reduced">50%: {texts.reduced}</Radio>
                  </Radio.Group>
                  {draft[field] === "reduced" && (
                    <Input.TextArea
                      value={draft[reasonField]}
                      onChange={(event) => update({ [reasonField]: event.target.value } as Partial<Draft>)}
                      autoSize={{ minRows: 2 }}
                      maxLength={1000}
                      placeholder={`Lý do chấm 50%, ít nhất ${config.min_reason_length} ký tự`}
                    />
                  )}
                </>
              ) : data.assessment ? (
                <span className="form-text">
                  {data.assessment[field] === "full" ? `100%: ${texts.full}` : `50%. Lý do: ${data.assessment[storedReason] ?? ""}`}
                </span>
              ) : (
                <span className="muted">Người đánh giá chưa chấm.</span>
              )}
            </div>
          ))}
        </Panel>
      )}
      {(editingSelf || reviewing) && (
        <Panel title={editingSelf ? "Gửi phiếu" : "Xác nhận phiếu"}>
          {editingSelf && day < period.due_to && (
            <Strip tone="warn">Phiếu gửi được từ ngày {date(period.due_to)}, ngày cuối của kỳ. Trước ngày này chỉ lưu được bản nháp.</Strip>
          )}
          {notes.length > 0 && (
            <Strip tone="warn">
              Chưa xác nhận được phiếu:
              <ul className="dash-list">{notes}</ul>
            </Strip>
          )}
          {confirming && notes.length === 0 && unfinished > 0 && (
            <Strip tone="warn">
              {official.full_name} còn {unfinished} công việc chưa báo xong. Sau khi xác nhận, các công việc này tính là chưa hoàn thành.
            </Strip>
          )}
          {reviewing && state !== "sent" && leader && (
            <Strip>Có thể chấm trước điểm đ, e. Ý kiến nhận xét và xác nhận làm được sau khi công chức gửi phiếu.</Strip>
          )}
          <div className="form-actions">
            {editingSelf && (
              <>
                <Button loading={busy === "save"} onClick={() => void run("save", saveSelf, "Đã lưu bản nháp của phiếu.")}>
                  Lưu bản nháp
                </Button>
                <Popconfirm
                  title="Gửi phiếu?"
                  description={`Phiếu được gửi cho ${evaluatorName}. Sau khi gửi, bạn chỉ sửa được khi phiếu được trả lại.`}
                  okText="Gửi phiếu"
                  cancelText="Không"
                  onConfirm={() => run("send", send, "Đã gửi phiếu.")}
                  disabled={day < period.due_to}
                >
                  <Button type="primary" loading={busy === "send"} disabled={day < period.due_to}>
                    Gửi phiếu
                  </Button>
                </Popconfirm>
              </>
            )}
            {reviewing && (
              <>
                <Button loading={busy === "save"} onClick={() => void run("save", () => saveReview(false), "Đã lưu.")}>
                  Lưu
                </Button>
                {confirming && (
                  <>
                    <Popconfirm
                      title="Trả lại phiếu?"
                      description={`${official.full_name} sửa xong sẽ gửi lại.`}
                      okText="Trả lại"
                      cancelText="Không"
                      onConfirm={() => run("return", () => patch(`monthly_forms?${filter}`, { submitted_at: null }).then(() => undefined), "Đã trả lại phiếu.")}
                    >
                      <Button loading={busy === "return"}>Trả lại để sửa</Button>
                    </Popconfirm>
                    <Popconfirm
                      title="Xác nhận phiếu?"
                      description={`Sau khi xác nhận, công việc, đề xuất và điểm đ, e của ${official.full_name} trong kỳ không thay đổi được nữa.`}
                      okText="Xác nhận"
                      cancelText="Không"
                      onConfirm={() => run("confirm", () => saveReview(true), "Đã xác nhận phiếu.")}
                      disabled={notes.length > 0}
                    >
                      <Button type="primary" loading={busy === "confirm"} disabled={notes.length > 0}>
                        Xác nhận phiếu
                      </Button>
                    </Popconfirm>
                  </>
                )}
              </>
            )}
          </div>
        </Panel>
      )}
      {mode === "self" && me.id === official.id && state === "confirmed" && open && (
        <Strip>Kết quả của kỳ được tổng hợp và khóa khi tổ chức cán bộ tổng hợp cả cơ quan. Bạn sẽ nhận thông báo lúc đó.</Strip>
      )}
    </div>
  );
}
