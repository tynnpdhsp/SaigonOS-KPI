// SPDX-License-Identifier: Apache-2.0
import { App, Button, Popconfirm, Select, Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useState } from "react";
import { useDirectory } from "../app/directory";
import { raterOf } from "../app/people";
import type { PageProps } from "../app/routes";
import { AnnualDecisionModal } from "../components/forms/AnnualDecisionModal";
import { type DossierFile, DossierFileModal } from "../components/forms/DossierFileModal";
import { LoadError } from "../components/LoadError";
import { PageHead } from "../components/PageHead";
import { Panel } from "../components/Panel";
import { PersonCell } from "../components/PersonCell";
import { levelTag } from "../components/tableColumns";
import { emptyText, pagination } from "../components/tablePresets";
import { useLiveVersion } from "../hooks/useLiveVersion";
import { useLoad } from "../hooks/useLoad";
import { useQueryParam } from "../hooks/useQueryParam";
import { ANNUAL_ORDER, ANNUAL_STAGE, type AnnualCase, type AnnualStage, scoreLevel } from "../model/annual";
import { LEVELS } from "../model/status";
import { loadAnnual, saveDossier } from "../services/annual";
import { number, points } from "../utils/format";

const STEPS: AnnualStage[] = ["form", "meeting", "party", "proposal", "decision", "decided", "ineligible"];

export function AnnualRatings({ go }: PageProps) {
  const directory = useDirectory();
  const { me, officials, units, managing, current, periods, personnel } = directory;
  const { message, modal } = App.useApp();
  const version = useLiveVersion();
  const year = current?.year ?? periods.at(-1)!.year;
  const [stageParam, setStageParam] = useQueryParam("stage");
  const [unitParam, setUnitParam] = useQueryParam("unit");
  const [selected, setSelected] = useState<number[]>([]);
  const [fileKind, setFileKind] = useState<DossierFile>();
  const [deciding, setDeciding] = useState(false);
  const [proposing, setProposing] = useState(false);
  const loaded = useLoad(() => loadAnnual(year, directory), [year, version]);

  const all = loaded.data ?? [];
  const unit = units.has(Number(unitParam)) ? Number(unitParam) : undefined;
  const stage = STEPS.includes(stageParam as AnnualStage) ? (stageParam as AnnualStage) : undefined;
  const inUnit = all.filter((item) => unit === undefined || item.official.unit_id === unit);
  const shown = inUnit
    .filter((item) => stage === undefined || item.stage === stage)
    .sort(
      (a, b) =>
        ANNUAL_ORDER.indexOf(a.stage) - ANNUAL_ORDER.indexOf(b.stage) ||
        a.official.unit_id - b.official.unit_id ||
        a.official.full_name.localeCompare(b.official.full_name, "vi"),
    );
  const rates = (item: AnnualCase) => raterOf(item.official, officials, units)?.id === me.id;
  const selectable = (item: AnnualCase) =>
    (personnel && !["decided", "ineligible"].includes(item.stage)) || (item.stage === "decision" && rates(item));
  const chosen = all.filter((item) => selected.includes(item.official.id) && selectable(item));
  const count = (value: AnnualStage) => inUnit.filter((item) => item.stage === value).length;
  const unitOptions = [...units.values()]
    .filter((item) => !managing.has(item.id) && all.some((row) => row.official.unit_id === item.id))
    .map((item) => ({ value: item.id, label: item.name }));

  function done() {
    setSelected([]);
    setFileKind(undefined);
    setDeciding(false);
    loaded.reload();
  }

  async function proposeAll() {
    setProposing(true);
    const ready = chosen.filter((item) => item.stage === "proposal");
    const failed: string[] = [];
    for (const item of ready) {
      try {
        await saveDossier(item, year, { proposed_level: item.proposal!.proposed_level });
      } catch (error) {
        failed.push(`${item.official.full_name}: ${(error as Error).message}`);
      }
    }
    const skipped = chosen.length - ready.length;
    setProposing(false);
    if (failed.length || skipped) {
      modal.warning({
        title: `Đã đề xuất cho ${ready.length - failed.length}/${chosen.length} người`,
        content: (
          <ul className="dash-list">
            {skipped > 0 && (
              <li>{skipped} người được bỏ qua vì chưa lập phiếu, chưa đủ biên bản họp, ý kiến cấp ủy hoặc đã có đề xuất.</li>
            )}
            {failed.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ),
      });
    } else {
      message.success(`Đã đề xuất mức theo điểm cho ${ready.length} người.`);
    }
    done();
  }

  const columns: ColumnsType<AnnualCase> = [
    {
      title: "Công chức",
      key: "official",
      width: 260,
      render: (_, item) => <PersonCell official={item.official} />,
    },
    {
      title: "Điểm trung bình",
      key: "average",
      align: "center",
      width: 150,
      sorter: (a, b) => (a.proposal?.average ?? -1) - (b.proposal?.average ?? -1),
      render: (_, item) => (
        <div className="cell-stack">
          <strong className="score-total">{points(item.proposal?.average)}</strong>
          <span className="muted">{number(item.proposal?.months ?? 0, 0)} tháng</span>
        </div>
      ),
    },
    {
      title: "Mức theo điểm",
      key: "score",
      align: "center",
      width: 190,
      render: (_, item) => {
        const level = scoreLevel(item.proposal);
        return (
          <div className="cell-stack">
            {levelTag(level ? LEVELS[level] : undefined)}
            {item.proposal?.capped && <span className="late">ngoài tỷ lệ xuất sắc</span>}
            {item.proposal?.forced_fail && <span className="late">bị kỷ luật trong năm</span>}
          </div>
        );
      },
    },
    {
      title: "Đề xuất, quyết định",
      key: "result",
      align: "center",
      width: 210,
      render: (_, item) => {
        if (item.rating) {
          return (
            <div className="cell-stack">
              {levelTag(LEVELS[item.rating.level])}
              <span className="muted">QĐ số {item.rating.decision_number}</span>
            </div>
          );
        }
        if (item.dossier?.proposed_level) {
          return levelTag(LEVELS[item.dossier.proposed_level]);
        }
        return <span className="muted">–</span>;
      },
    },
    {
      title: "Bước",
      key: "stage",
      align: "center",
      width: 170,
      render: (_, item) => <Tag color={ANNUAL_STAGE[item.stage].color}>{ANNUAL_STAGE[item.stage].label}</Tag>,
    },
  ];

  const deciders = chosen.filter((item) => item.stage === "decision" && rates(item));
  const toolbar = selected.length > 0 && (
    <div className="bulk-bar">
      <span>Đã chọn {chosen.length} người</span>
      {personnel && (
        <>
          <Button onClick={() => setFileKind("minutes")}>Gắn biên bản họp</Button>
          {chosen.some((item) => item.needsParty) && <Button onClick={() => setFileKind("party")}>Gắn ý kiến cấp ủy</Button>}
          <Popconfirm
            title="Đề xuất mức theo điểm"
            description="Mỗi người được đề xuất mức tương ứng với điểm. Người đủ điểm xuất sắc nhưng ngoài tỷ lệ được xếp xuất sắc được đề xuất hoàn thành tốt."
            okText="Đề xuất"
            cancelText="Đóng"
            onConfirm={() => void proposeAll()}
          >
            <Button type="primary" loading={proposing}>
              Đề xuất mức theo điểm
            </Button>
          </Popconfirm>
        </>
      )}
      {deciders.length > 0 && (
        <Button type="primary" onClick={() => setDeciding(true)}>
          Quyết định theo đề xuất ({deciders.length})
        </Button>
      )}
      <Button type="link" onClick={() => setSelected([])}>
        Bỏ chọn
      </Button>
    </div>
  );

  return (
    <>
      <PageHead
        title={`Xếp loại chất lượng năm ${year}`}
        text="Tổ chức cán bộ gắn biên bản họp và ý kiến cấp ủy rồi đề xuất mức. Người có thẩm quyền quyết định theo Điều 21."
      >
        <Select
          allowClear
          placeholder="Mọi bước"
          value={stage}
          onChange={(value?: AnnualStage) => setStageParam(value ?? null)}
          options={STEPS.filter((value) => count(value) > 0).map((value) => ({
            value,
            label: `${ANNUAL_STAGE[value].label} (${count(value)})`,
          }))}
          style={{ width: 230 }}
          aria-label="Bước"
        />
        <Select
          allowClear
          placeholder="Mọi đơn vị"
          value={unit}
          onChange={(id?: number) => setUnitParam(id === undefined ? null : String(id))}
          options={unitOptions}
          style={{ width: 300 }}
          aria-label="Đơn vị"
        />
      </PageHead>
      <Panel
        title={`${count("decided")}/${inUnit.length - count("ineligible")} người đã có quyết định xếp loại`}
        extra={<span className="muted">Bấm vào một dòng để mở hồ sơ</span>}
        flush
      >
        {toolbar}
        {loaded.error ? (
          <LoadError message={loaded.error} onRetry={loaded.reload} />
        ) : (
          <Table
            rowKey={(item) => item.official.id}
            tableLayout="fixed"
            loading={loaded.loading && !loaded.data}
            dataSource={shown}
            columns={columns}
            pagination={pagination("người")}
            locale={emptyText("Không có hồ sơ ở bước này")}
            scroll={{ x: 1060 }}
            rowSelection={
              personnel || all.some(rates)
                ? {
                    selectedRowKeys: selected,
                    onChange: (keys) => setSelected(keys as number[]),
                    getCheckboxProps: (item) => ({ disabled: !selectable(item) }),
                  }
                : undefined
            }
            rowClassName={(item) => (item.stage === "decision" && rates(item) ? "clickable needs-me" : "clickable")}
            onRow={(item) => ({ onClick: () => go(`annual-ratings/${item.official.id}`) })}
          />
        )}
      </Panel>
      <DossierFileModal kind={fileKind} people={chosen} year={year} onClose={() => setFileKind(undefined)} onDone={done} />
      <AnnualDecisionModal open={deciding} people={deciders} year={year} onClose={() => setDeciding(false)} onDone={done} />
    </>
  );
}
