// SPDX-License-Identifier: Apache-2.0
import { UploadOutlined } from "@ant-design/icons";
import { Button, Col, Result, Row, Skeleton, Tag } from "antd";
import { type ReactNode, useState } from "react";
import { useDirectory } from "../app/directory";
import { nameOf, raterOf } from "../app/people";
import { idOf, type PageProps } from "../app/routes";
import { ProposePanel } from "../components/actions/ProposePanel";
import { RatePanel } from "../components/actions/RatePanel";
import { AnnualSteps } from "../components/AnnualSteps";
import { FactStrip } from "../components/FactStrip";
import { FileList } from "../components/FileList";
import { type DossierFile, DossierFileModal } from "../components/forms/DossierFileModal";
import { LoadError } from "../components/LoadError";
import { PageHead } from "../components/PageHead";
import { Panel } from "../components/Panel";
import { ResultVersions, type VersionRow } from "../components/ResultVersions";
import { Strip } from "../components/Strip";
import { levelTag } from "../components/tableColumns";
import { useLiveVersion } from "../hooks/useLiveVersion";
import { useLoad } from "../hooks/useLoad";
import { ANNUAL_STAGE, scoreLevel } from "../model/annual";
import { LEVELS, RATING_LEVELS } from "../model/status";
import { annualHistory, loadAnnual } from "../services/annual";
import { date, dateTime, number, points } from "../utils/format";

export function AnnualDossier({ go, path }: PageProps) {
  const id = idOf(path);
  const directory = useDirectory();
  const { me, officials, units, current, periods, personnel } = directory;
  const version = useLiveVersion();
  const year = current?.year ?? periods.at(-1)!.year;
  const [fileKind, setFileKind] = useState<DossierFile>();
  const loaded = useLoad(async () => {
    const [cases, [ratings, documents]] = await Promise.all([loadAnnual(year, directory), annualHistory(id, year)]);
    return { item: cases.find((item) => item.official.id === id), ratings, documents };
  }, [id, year, version]);

  if (loaded.error) {
    return <LoadError message={loaded.error} onRetry={loaded.reload} />;
  }
  if (!loaded.data) {
    return <Skeleton active paragraph={{ rows: 10 }} />;
  }
  const { item, ratings, documents } = loaded.data;
  if (!item) {
    return (
      <Result
        status="404"
        title="Không có hồ sơ xếp loại này"
        subTitle="Công chức không thuộc diện xếp loại hoặc nằm ngoài phạm vi bạn được xem."
        extra={<Button onClick={() => go("annual-ratings")}>Về danh sách xếp loại năm</Button>}
      />
    );
  }

  const { official, proposal, form, dossier, rating } = item;
  const rater = raterOf(official, officials, units);
  const mine = rater?.id === me.id;
  const open = !["decided", "ineligible"].includes(item.stage);
  const level = scoreLevel(proposal);
  const rows: VersionRow[] = ratings.map((row) => ({
    version: row.version,
    level: row.level,
    decision_number: row.decision_number,
    decision_date: row.decision_date,
    at: row.decided_at,
    by: row.decided_by,
    appeal: row.appeal_id,
    reason: row.note,
  }));

  let title = "";
  let action: ReactNode;
  let status: ReactNode;
  if (item.stage === "decision" && mine) {
    title = "Quyết định xếp loại";
    action = <RatePanel item={item} year={year} onDone={loaded.reload} />;
  } else if (personnel && (item.stage === "proposal" || item.stage === "decision")) {
    title = item.stage === "decision" ? "Sửa đề xuất" : "Đề xuất mức xếp loại";
    action = <ProposePanel item={item} year={year} onDone={loaded.reload} />;
  }
  if (item.stage === "ineligible") {
    status = (
      <Strip tone="warn">
        Mới có {proposal?.months ?? 0} tháng có kết quả trong năm, chưa đủ 06 tháng nên không xếp loại (khoản 1 Điều 11).
      </Strip>
    );
  } else if (item.stage === "decided") {
    status = (
      <Strip tone="ok">
        {nameOf(officials, rating!.decided_by)} quyết định mức {RATING_LEVELS[rating!.level].toLowerCase()} theo Quyết định số{" "}
        {rating!.decision_number} ngày {date(rating!.decision_date)}.
      </Strip>
    );
  } else if (item.stage === "decision" && !mine) {
    status = <Strip>Đang chờ {rater?.full_name ?? "người có thẩm quyền"} quyết định.</Strip>;
  } else if (item.stage === "form") {
    status = <Strip tone="warn">{official.full_name} chưa lập Phiếu xếp loại chất lượng theo Mẫu số 02.</Strip>;
  } else if (item.stage === "meeting" || item.stage === "party") {
    status = (
      <Strip>Cần {item.stage === "party" ? "ý kiến của cấp ủy" : "biên bản họp nhận xét, đánh giá"} trước khi đề xuất mức xếp loại.</Strip>
    );
  }

  const fileBlock = (kind: DossierFile, label: string, file: string | null) => (
    <div className="dossier-file">
      <div className="dossier-file-head">
        <span className="form-label">{label}</span>
        {personnel && open && (
          <Button size="small" icon={<UploadOutlined />} onClick={() => setFileKind(kind)}>
            {file ? "Thay file" : "Tải lên"}
          </Button>
        )}
      </div>
      {file ? <FileList ids={[file]} /> : <span className="muted">Chưa có</span>}
    </div>
  );

  const content = (
    <Panel title="Phiếu và hồ sơ">
      <FactStrip
        columns={action ? 2 : 4}
        items={[
          {
            label: "Điểm trung bình các tháng",
            value: (
              <>
                <strong className="fact-number">{points(proposal?.average)}</strong>
                <span className="fact-sub">{number(proposal?.months ?? 0, 0)}/12 tháng có kết quả</span>
              </>
            ),
          },
          {
            label: "Mức tương ứng với điểm",
            value: (
              <span className="fact-line">
                {levelTag(level ? LEVELS[level] : undefined)}
                {proposal?.capped && <span className="late">Ngoài tỷ lệ được xếp xuất sắc (khoản 5 Điều 20)</span>}
                {proposal?.forced_fail && <span className="late">Bị kỷ luật trong năm (khoản 4 Điều 20)</span>}
              </span>
            ),
          },
          {
            label: "Tự xếp loại (Mẫu số 02, mục II)",
            value: (
              <>
                {form ? RATING_LEVELS[form.self_level] : "Chưa lập phiếu"}
                {form && <span className="fact-sub">lập lúc {dateTime(form.submitted_at)}</span>}
              </>
            ),
          },
          {
            label: "Đề xuất của tổ chức cán bộ",
            value: (
              <>
                {dossier?.proposed_level ? RATING_LEVELS[dossier.proposed_level] : "Chưa đề xuất"}
                {dossier?.proposed_at && (
                  <span className="fact-sub">
                    {nameOf(officials, dossier.proposed_by)} lúc {dateTime(dossier.proposed_at)}
                  </span>
                )}
              </>
            ),
          },
        ]}
      />
      {dossier?.proposal_note && (
        <div className="form-texts">
          <label>
            <span className="form-label">Ghi chú của tổ chức cán bộ</span>
            <span className="form-text">{dossier.proposal_note}</span>
          </label>
        </div>
      )}
      {fileBlock("minutes", "Biên bản họp nhận xét, đánh giá", dossier?.minutes_file ?? null)}
      {item.needsParty && fileBlock("party", "Ý kiến nhận xét, đánh giá của cấp ủy", dossier?.party_file ?? null)}
    </Panel>
  );

  return (
    <>
      <PageHead
        title={`Hồ sơ xếp loại năm ${year} của ${official.full_name}`}
        text={`${official.title} ${units.get(official.unit_id)?.name ?? ""}`}
      >
        <Tag color={ANNUAL_STAGE[item.stage].color} className="head-tag">
          {ANNUAL_STAGE[item.stage].label}
        </Tag>
        <Button onClick={() => go("annual-ratings")}>Quay lại danh sách</Button>
      </PageHead>
      <div className="stack">
        {status}
        {item.stage !== "ineligible" && (
          <Panel title="Trình tự xếp loại theo Điều 21">
            <AnnualSteps item={item} />
          </Panel>
        )}
        {action ? (
          <Row gutter={[16, 16]}>
            <Col xs={24} xl={14}>
              {content}
            </Col>
            <Col xs={24} xl={10}>
              <Panel title={title}>{action}</Panel>
            </Col>
          </Row>
        ) : (
          content
        )}
        {rows.length > 0 && (
          <Panel
            title="Các quyết định xếp loại năm"
            extra={<span className="muted">Bản cũ được giữ nguyên, bản mới nhất là kết quả hiện hành</span>}
            flush
          >
            <ResultVersions
              kind="annual"
              official={official.id}
              year={year}
              rows={rows}
              documents={documents}
              open={(appeal) => go(`appeals/${appeal}`)}
              onPrinted={loaded.reload}
            />
          </Panel>
        )}
      </div>
      <DossierFileModal
        kind={fileKind}
        people={[item]}
        year={year}
        onClose={() => setFileKind(undefined)}
        onDone={() => {
          setFileKind(undefined);
          loaded.reload();
        }}
      />
    </>
  );
}
