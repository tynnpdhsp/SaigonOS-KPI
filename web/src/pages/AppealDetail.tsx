// SPDX-License-Identifier: Apache-2.0
import { App, Button, Col, Result, Row, Skeleton, Tag } from "antd";
import { type ReactNode, useState } from "react";
import { useDirectory } from "../app/directory";
import { nameOf } from "../app/people";
import { idOf, type PageProps } from "../app/routes";
import { ResolvePanel, type Standing } from "../components/actions/ResolvePanel";
import { FactStrip } from "../components/FactStrip";
import { LoadError } from "../components/LoadError";
import { PageHead } from "../components/PageHead";
import { Panel } from "../components/Panel";
import { ResultVersions, type VersionRow } from "../components/ResultVersions";
import { Strip } from "../components/Strip";
import { useLiveVersion } from "../hooks/useLiveVersion";
import { useLoad } from "../hooks/useLoad";
import { APPEAL_STATE, appealStateOf, appealSubject } from "../model/status";
import type { AnnualProposal, AnnualRating, AppealCase, LevelCode, ResultDocument, ResultRevision, Score } from "../model/types";
import { get } from "../services/api";
import { startAppeal } from "../services/workflow";
import { date, dateTime, dueNote, today } from "../utils/format";

const DOCUMENT_FIELDS = "select=id,kind,official_id,period_id,year,version,file_id,created_by,created_at";

interface Versions {
  rows: VersionRow[];
  documents: ResultDocument[];
  standing: Standing | undefined;
  levels?: LevelCode[];
}

function allowedLevels(proposal: AnnualProposal | undefined): LevelCode[] | undefined {
  if (!proposal) {
    return undefined;
  }
  if (!proposal.eligible || !proposal.proposed_level) {
    return [];
  }
  return proposal.capped || proposal.proposed_level === "excellent" ? ["excellent", "good"] : [proposal.proposed_level];
}

async function monthlyVersions(appeal: AppealCase): Promise<Versions> {
  const filter = `period_id=eq.${appeal.period_id}&official_id=eq.${appeal.official_id}`;
  const [base, revisions, documents] = await Promise.all([
    get<Score[]>(`period_results?${filter}&select=general_points,result_points,total,score_level`),
    get<ResultRevision[]>(`result_revisions?${filter}&order=version`),
    get<ResultDocument[]>(`result_documents?kind=eq.monthly&${filter}&${DOCUMENT_FIELDS}`),
  ]);
  const first = base[0];
  const rows: VersionRow[] = [
    ...(first
      ? [
          {
            version: 1,
            general_points: first.general_points,
            result_points: first.result_points,
            total: first.total,
            score_level: first.score_level,
            at: null,
            by: null,
            appeal: null,
            reason: null,
          },
        ]
      : []),
    ...revisions.map((revision) => ({
      version: revision.version,
      general_points: revision.general_points,
      result_points: revision.result_points,
      total: revision.total,
      score_level: revision.score_level,
      at: revision.decided_at,
      by: revision.decided_by,
      appeal: revision.appeal_id,
      reason: revision.reason,
    })),
  ];
  const latest = rows.at(-1);
  return {
    rows,
    documents,
    standing: latest && {
      general_points: latest.general_points,
      result_points: latest.result_points,
      total: latest.total,
      version: latest.version,
    },
  };
}

async function annualVersions(appeal: AppealCase, resolving: boolean): Promise<Versions> {
  const filter = `official_id=eq.${appeal.official_id}&year=eq.${appeal.year}`;
  const [ratings, documents, proposals] = await Promise.all([
    get<AnnualRating[]>(`annual_ratings?${filter}&order=version`),
    get<ResultDocument[]>(`result_documents?kind=eq.annual&${filter}&${DOCUMENT_FIELDS}`),
    resolving ? get<AnnualProposal[]>(`rpc/annual_proposals?year=${appeal.year}`) : Promise.resolve([]),
  ]);
  const rows: VersionRow[] = ratings.map((rating) => ({
    version: rating.version,
    level: rating.level,
    decision_number: rating.decision_number,
    decision_date: rating.decision_date,
    at: rating.decided_at,
    by: rating.decided_by,
    appeal: rating.appeal_id,
    reason: rating.note,
  }));
  const latest = ratings.at(-1);
  return {
    rows,
    documents,
    standing: latest && { level: latest.level, version: latest.version },
    levels: resolving ? allowedLevels(proposals.find((item) => item.official_id === appeal.official_id)) : undefined,
  };
}

export function AppealDetail({ go, path }: PageProps) {
  const id = idOf(path);
  const { me, officials } = useDirectory();
  const { message } = App.useApp();
  const version = useLiveVersion();
  const [busy, setBusy] = useState(false);
  const loaded = useLoad(async () => {
    const [appeal] = await get<AppealCase[]>(`appeal_cases?id=eq.${id}`);
    if (!appeal) {
      return null;
    }
    const resolving = appeal.status === "open" && appeal.resolver_id === me.id;
    const versions = appeal.period_id !== null ? await monthlyVersions(appeal) : await annualVersions(appeal, resolving);
    return { appeal, versions };
  }, [id, version]);

  if (loaded.error) {
    return <LoadError message={loaded.error} onRetry={loaded.reload} />;
  }
  if (loaded.data === undefined) {
    return <Skeleton active paragraph={{ rows: 8 }} />;
  }
  if (loaded.data === null) {
    return (
      <Result
        status="404"
        title={`Không có kiến nghị số ${id}`}
        subTitle="Kiến nghị không có hoặc nằm ngoài phạm vi bạn được xem."
        extra={<Button onClick={() => go("")}>Về trang đầu</Button>}
      />
    );
  }

  const { appeal, versions } = loaded.data;
  const day = today();
  const state = appealStateOf(appeal, day);
  const mine = appeal.official_id === me.id;
  const resolver = nameOf(officials, appeal.resolver_id);
  const monthly = appeal.period_id !== null;
  const note = appeal.status === "open" && appeal.opened_at ? dueNote(appeal.due_on, day) : undefined;
  const latest = versions.rows.at(-1);

  async function resend() {
    setBusy(true);
    try {
      await startAppeal(appeal.id);
      message.success(`Đã gửi kiến nghị số ${appeal.id}.`);
      setTimeout(loaded.reload, 1500);
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const resolving = appeal.status === "open" && appeal.opened_at !== null && appeal.resolver_id === me.id;
  let status: ReactNode;
  if (state === "unsent") {
    status = (
      <Strip tone="warn">
        <div className="strip-row">
          <span>Kiến nghị đã lưu nhưng chưa gửi tới người giải quyết.</span>
          {mine && (
            <Button type="primary" loading={busy} onClick={() => void resend()}>
              Gửi lại
            </Button>
          )}
        </div>
      </Strip>
    );
  } else if (resolving) {
    status =
      state === "overdue" ? (
        <Strip tone="error">Kiến nghị đã quá hạn giải quyết ngày {date(appeal.due_on)}. Hãy giải quyết ngay.</Strip>
      ) : (
        <Strip>Bạn là người giải quyết kiến nghị này, hạn {date(appeal.due_on)}.</Strip>
      );
  } else if (state === "waiting") {
    status = <Strip>Đang chờ {resolver} giải quyết, hạn {date(appeal.due_on)}.</Strip>;
  } else if (state === "overdue") {
    status = (
      <Strip tone="error">
        Kiến nghị đã quá hạn giải quyết ngày {date(appeal.due_on)}, vẫn đang chờ {resolver} giải quyết.
      </Strip>
    );
  } else if (state === "accepted") {
    status = (
      <Strip tone="ok">
        Kiến nghị được chấp nhận ngày {date(appeal.responded_at)}.{" "}
        {latest && `Kết quả hiện hành là bản ${latest.version}, các bản trước vẫn được giữ.`}
      </Strip>
    );
  } else {
    status = <Strip>Kiến nghị không được chấp nhận ngày {date(appeal.responded_at)}. Kết quả giữ nguyên.</Strip>;
  }

  const content = (
    <Panel title="Thông tin kiến nghị">
      <FactStrip
        columns={resolving ? 2 : 3}
        items={[
          { label: "Người kiến nghị", value: nameOf(officials, appeal.official_id) },
          {
            label: "Kiến nghị về",
            value: monthly ? (
              <a onClick={() => go(`forms/${appeal.period_id}/${appeal.official_id}`)}>{appealSubject(appeal)}</a>
            ) : (
              appealSubject(appeal)
            ),
          },
          { label: "Người giải quyết", value: nameOf(officials, appeal.responded_by ?? appeal.resolver_id) },
          { label: "Ngày gửi", value: appeal.opened_at ? dateTime(appeal.opened_at) : "Chưa gửi" },
          {
            label: "Hạn giải quyết",
            value: appeal.opened_at ? (
              <>
                {date(appeal.due_on)}
                {note && <span className={note.late ? "late" : "left"}> ({note.text})</span>}
              </>
            ) : (
              "–"
            ),
          },
          { label: "Ngày trả lời", value: appeal.responded_at ? dateTime(appeal.responded_at) : "Chưa trả lời" },
        ]}
      />
      <div className="form-texts">
        <label>
          <span className="form-label">Nội dung kiến nghị</span>
          <span className="form-text">{appeal.content}</span>
        </label>
        {appeal.response && (
          <label>
            <span className="form-label">Trả lời của {nameOf(officials, appeal.responded_by)}</span>
            <span className="form-text">{appeal.response}</span>
          </label>
        )}
      </div>
    </Panel>
  );
  const history = (
    <Panel
      title={monthly ? "Các phiên bản kết quả tháng" : "Các quyết định xếp loại năm"}
      extra={<span className="muted">Bản cũ được giữ nguyên, bản mới nhất là kết quả hiện hành</span>}
      flush
    >
      <ResultVersions
        kind={monthly ? "monthly" : "annual"}
        official={appeal.official_id}
        period={appeal.period_id ?? undefined}
        year={appeal.year}
        rows={versions.rows}
        documents={versions.documents}
        open={(appealId) => go(`appeals/${appealId}`)}
        onPrinted={loaded.reload}
      />
    </Panel>
  );

  return (
    <>
      <PageHead title={`Kiến nghị số ${appeal.id}`} text={`Về ${appealSubject(appeal).toLowerCase()}`}>
        <Tag color={APPEAL_STATE[state].color} className="head-tag">
          {APPEAL_STATE[state].label}
        </Tag>
        <Button onClick={() => go(mine ? "my-appeals" : "team-appeals")}>Quay lại danh sách</Button>
      </PageHead>
      <div className="stack">
        {status}
        {resolving ? (
          <Row gutter={[16, 16]}>
            <Col xs={24} xl={14}>
              {content}
            </Col>
            <Col xs={24} xl={10}>
              <Panel title="Giải quyết kiến nghị">
                <ResolvePanel appeal={appeal} standing={versions.standing} levels={versions.levels} onDone={loaded.reload} />
              </Panel>
            </Col>
          </Row>
        ) : (
          content
        )}
        {history}
      </div>
    </>
  );
}
