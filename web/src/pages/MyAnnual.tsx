// SPDX-License-Identifier: Apache-2.0
import { DownloadOutlined } from "@ant-design/icons";
import { App, Button, Radio, Skeleton, Table } from "antd";
import type { ColumnsType } from "antd/es/table";
import { type ReactNode, useEffect, useState } from "react";
import { useDirectory } from "../app/directory";
import { nameOf, raterOf } from "../app/people";
import type { PageProps } from "../app/routes";
import { AnnualSteps } from "../components/AnnualSteps";
import { FactStrip } from "../components/FactStrip";
import { LoadError } from "../components/LoadError";
import { PageHead } from "../components/PageHead";
import { Panel } from "../components/Panel";
import { Strip } from "../components/Strip";
import { levelTag } from "../components/tableColumns";
import { emptyText, pagination } from "../components/tablePresets";
import { useLiveVersion } from "../hooks/useLiveVersion";
import { useLoad } from "../hooks/useLoad";
import { scoreLevel } from "../model/annual";
import { LEVEL_ORDER, LEVELS, RATING_LEVELS } from "../model/status";
import type { LevelCode, PublishedRating, ResultDocument } from "../model/types";
import { DOCUMENT_FIELDS, loadAnnual, publishedRatings } from "../services/annual";
import { get, patch, post } from "../services/api";
import { download } from "../services/files";
import { date, number, points } from "../utils/format";

export function MyAnnual({ go, path }: PageProps) {
  const { me, officials, units, unit, current, periods } = useDirectory();
  const { message } = App.useApp();
  const version = useLiveVersion();
  const year = Number(path.split("/")[1]) || current?.year || periods.at(-1)!.year;
  const [choice, setChoice] = useState<LevelCode>();
  const [busy, setBusy] = useState(false);
  const loaded = useLoad(async () => {
    const [cases, published, documents] = await Promise.all([
      loadAnnual(year, { officials, units }),
      publishedRatings(year),
      get<ResultDocument[]>(`result_documents?kind=eq.annual&official_id=eq.${me.id}&year=eq.${year}&order=version.desc&${DOCUMENT_FIELDS}`),
    ]);
    return { item: cases.find((item) => item.official.id === me.id), published, document: documents[0] };
  }, [year, version]);

  useEffect(() => {
    setChoice(loaded.data?.item?.form?.self_level);
  }, [loaded.data]);

  if (loaded.error) {
    return <LoadError message={loaded.error} onRetry={loaded.reload} />;
  }
  const head = (
    <PageHead
      title={`Xếp loại chất lượng năm ${year}`}
      text="Phiếu xếp loại chất lượng theo Mẫu số 02 và kết quả xếp loại theo Điều 21 Nghị định 335/2025/NĐ-CP."
    />
  );
  if (!loaded.data) {
    return (
      <>
        {head}
        <Skeleton active paragraph={{ rows: 10 }} />
      </>
    );
  }

  const { item, published, document } = loaded.data;
  const rater = raterOf(me, officials, units);
  const editable = item !== undefined && ["form", "meeting", "party", "proposal"].includes(item.stage);
  const level = scoreLevel(item?.proposal);

  async function save() {
    if (!choice) {
      message.error("Hãy chọn mức tự xếp loại");
      return;
    }
    setBusy(true);
    try {
      if (item?.form) {
        await patch(`annual_forms?official_id=eq.${me.id}&year=eq.${year}`, { self_level: choice });
      } else {
        await post("annual_forms", { official_id: me.id, year, self_level: choice });
      }
      message.success("Đã lưu phiếu xếp loại chất lượng.");
      loaded.reload();
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  let status: ReactNode;
  if (!item) {
    status = <Strip>Bạn không thuộc diện xếp loại chất lượng của cơ quan trong năm {year}.</Strip>;
  } else if (item.stage === "ineligible") {
    status = (
      <Strip tone="warn">
        Năm {year} bạn mới có {item.proposal?.months ?? 0} tháng có kết quả, chưa đủ 06 tháng nên không xếp loại chất lượng (khoản 1 Điều 11).
      </Strip>
    );
  } else if (item.stage === "form") {
    status = <Strip>Hãy tự đánh giá, xếp loại ở mục II rồi lưu phiếu. Phiếu sửa được tới khi tổ chức cán bộ đề xuất mức xếp loại.</Strip>;
  } else if (item.stage === "decision") {
    status = (
      <Strip>
        Tổ chức cán bộ đã đề xuất mức {RATING_LEVELS[item.dossier!.proposed_level!].toLowerCase()}, đang chờ {rater?.full_name ?? "người có thẩm quyền"} quyết định.
      </Strip>
    );
  } else if (item.stage === "decided") {
    status = (
      <Strip tone="ok">
        <div className="strip-row">
          <span>
            Năm {year} bạn được xếp loại <strong>{RATING_LEVELS[item.rating!.level].toLowerCase()}</strong> theo Quyết định số{" "}
            {item.rating!.decision_number} ngày {date(item.rating!.decision_date)}.
          </span>
          <a onClick={() => go(`my-appeals?subject=y:${year}`)}>Gửi kiến nghị nếu chưa đồng ý</a>
        </div>
      </Strip>
    );
  } else {
    status = <Strip>Phiếu đã lập. Tổ chức cán bộ đang tổng hợp ý kiến tại cuộc họp nhận xét, đánh giá để đề xuất mức xếp loại.</Strip>;
  }

  const columns: ColumnsType<PublishedRating> = [
    { title: "Họ và tên", dataIndex: "full_name", width: 230, render: (name: string) => <strong>{name}</strong> },
    { title: "Chức vụ", dataIndex: "title", width: 190 },
    { title: "Đơn vị", dataIndex: "unit_name" },
    {
      title: "Mức xếp loại",
      dataIndex: "level",
      width: 220,
      align: "center",
      render: (value: LevelCode) => levelTag(LEVELS[value]),
    },
    {
      title: "Quyết định",
      key: "decision",
      width: 190,
      render: (_, row) => (
        <div className="cell-stack left-stack">
          <span>Số {row.decision_number}</span>
          <span className="muted">ngày {date(row.decision_date)}</span>
        </div>
      ),
    },
  ];

  const form = item && item.stage !== "ineligible" && (
    <Panel title="Phiếu xếp loại chất lượng" extra={<span className="muted">Mẫu số 02, Phụ lục II Nghị định 335/2025/NĐ-CP</span>}>
      <FactStrip
        items={[
          { label: "Năm xếp loại", value: year },
          { label: "Họ và tên", value: me.full_name },
          { label: "Chức vụ, chức danh", value: me.title },
          { label: "Đơn vị công tác", value: unit?.name ?? "" },
        ]}
      />
      <div className="block-title">I. Kết quả theo dõi, đánh giá trong năm</div>
      <FactStrip
        items={[
          { label: "Điểm trung bình các tháng", value: <strong className="fact-number">{points(item.proposal?.average)}</strong> },
          { label: "Số tháng có kết quả", value: `${number(item.proposal?.months ?? 0, 0)}/12 tháng` },
          { label: "Mức tương ứng với điểm", value: levelTag(level ? LEVELS[level] : undefined) },
          { label: "Điểm từng tháng", value: <a onClick={() => go("my-scores")}>Xem trang Điểm của tôi</a> },
        ]}
      />
      <div className="block-title">II. Tự đánh giá, xếp loại chất lượng</div>
      {editable ? (
        <div className="form-choices">
          <Radio.Group value={choice} onChange={(event) => setChoice(event.target.value as LevelCode)} className="form-choices">
            {LEVEL_ORDER.map((code) => (
              <Radio key={code} value={code}>
                {RATING_LEVELS[code]}
              </Radio>
            ))}
          </Radio.Group>
          <div className="form-actions">
            <Button type="primary" loading={busy} onClick={() => void save()} disabled={choice === item.form?.self_level}>
              {item.form ? "Lưu thay đổi" : "Lập phiếu"}
            </Button>
            {item.form && <span className="muted">Lập ngày {date(item.form.submitted_at)}</span>}
          </div>
        </div>
      ) : (
        <span className="form-text">{item.form ? RATING_LEVELS[item.form.self_level] : "Chưa lập phiếu"}</span>
      )}
    </Panel>
  );

  const decision = item?.rating && (
    <Panel title="Kết quả xếp loại">
      <FactStrip
        items={[
          { label: "Mức xếp loại", value: levelTag(LEVELS[item.rating.level]) },
          { label: "Quyết định số", value: item.rating.decision_number },
          { label: "Ngày ký", value: date(item.rating.decision_date) },
          { label: "Người quyết định", value: nameOf(officials, item.rating.decided_by) },
        ]}
      />
      {item.rating.handling && (
        <div className="form-texts">
          <label>
            <span className="form-label">Đề xuất phương án xử lý</span>
            <span className="form-text">{item.rating.handling}</span>
          </label>
        </div>
      )}
      <div className="form-actions">
        {document ? (
          <Button icon={<DownloadOutlined />} onClick={() => void download(document.file_id)}>
            Tải phiếu Mẫu 02 bản {document.version}
          </Button>
        ) : (
          <span className="muted">Phiếu Mẫu 02 chưa được in.</span>
        )}
      </div>
    </Panel>
  );

  return (
    <>
      {head}
      <div className="stack">
        {status}
        {item && item.stage !== "ineligible" && (
          <Panel title="Trình tự xếp loại theo Điều 21">
            <AnnualSteps item={item} />
          </Panel>
        )}
        {decision}
        {form}
        <Panel
          title={`Kết quả xếp loại năm ${year} được công khai`}
          extra={<span className="muted">Điểm đ khoản 1 và khoản 2 Điều 21</span>}
          flush
        >
          <Table
            rowKey="official_id"
            tableLayout="fixed"
            dataSource={published}
            columns={columns}
            pagination={pagination("người")}
            locale={emptyText("Chưa có quyết định xếp loại nào được công khai")}
            scroll={{ x: 1000 }}
          />
        </Panel>
      </div>
    </>
  );
}
