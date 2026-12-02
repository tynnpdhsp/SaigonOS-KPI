// SPDX-License-Identifier: Apache-2.0
import { Segmented, Select, Table, Tag, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useDirectory } from "../app/directory";
import type { PageProps } from "../app/routes";
import { LoadError } from "../components/LoadError";
import { PageHead } from "../components/PageHead";
import { Panel } from "../components/Panel";
import { PersonCell } from "../components/PersonCell";
import { Strip } from "../components/Strip";
import { emptyText, pagination } from "../components/tablePresets";
import { useLiveVersion } from "../hooks/useLiveVersion";
import { useLoad } from "../hooks/useLoad";
import { useQueryParam } from "../hooks/useQueryParam";
import { yearLevel } from "../model/status";
import type { Official, SummaryRow, Unit } from "../model/types";
import { get } from "../services/api";
import { points } from "../utils/format";

interface Line {
  person: Official;
  parts: Map<string, SummaryRow>;
}

const QUARTERS = ["I", "II", "III", "IV"];

function inside(unit: number, root: number, units: Map<number, Unit>): boolean {
  for (let id: number | null | undefined = unit; id !== null && id !== undefined; id = units.get(id)?.parent_id) {
    if (id === root) {
      return true;
    }
  }
  return false;
}

function cell(row: SummaryRow | undefined) {
  if (!row) {
    return <span className="muted">–</span>;
  }
  return (
    <div className="cell-stack">
      <span>{points(row.average)}</span>
      {row.months < row.expected && (
        <span className="muted">
          {row.months}/{row.expected} kỳ
        </span>
      )}
    </div>
  );
}

export function Results(_: PageProps) {
  const { me, officials, units, managing, periods, current, config, heads, personnel, leader } = useDirectory();
  const version = useLiveVersion();
  const years = [...new Set(periods.map((period) => period.year))].sort((a, b) => b - a);
  const [yearParam, setYearParam] = useQueryParam("year");
  const [unitParam, setUnitParam] = useQueryParam("unit");
  const [viewParam, setViewParam] = useQueryParam("view");
  const year = years.includes(Number(yearParam)) ? Number(yearParam) : (current?.year ?? years[0]);
  const view = viewParam === "months" ? "months" : "parts";
  const unit = units.has(Number(unitParam)) ? Number(unitParam) : undefined;
  const loaded = useLoad(() => (year ? get<SummaryRow[]>(`rpc/results_summary?year=${year}`) : Promise.resolve([])), [year, version]);

  if (loaded.error) {
    return <LoadError message={loaded.error} onRetry={loaded.reload} />;
  }
  const everyone = personnel || leader;
  const people = [...officials.values()]
    .filter((person) => !managing.has(person.unit_id))
    .filter((person) => everyone || (heads && inside(person.unit_id, me.unit_id, units)) || person.id === me.id)
    .filter((person) => unit === undefined || inside(person.unit_id, unit, units))
    .sort((a, b) => a.full_name.localeCompare(b.full_name, "vi"));
  const lines: Line[] = people.map((person) => ({
    person,
    parts: new Map(
      (loaded.data ?? []).filter((row) => row.official_id === person.id).map((row) => [`${row.part}:${row.number}`, row]),
    ),
  }));
  const kind = periods.find((period) => period.year === year)?.kind ?? "month";
  const months = periods.filter((period) => period.year === year && period.kind === "month").map((period) => period.number);
  const yearly = (line: Line) => line.parts.get("year:1");

  const columns: ColumnsType<Line> = [
    {
      title: "Công chức",
      key: "person",
      fixed: "left",
      width: 260,
      render: (_, line) => <PersonCell official={line.person} />,
    },
    {
      title: "Cả năm",
      key: "year",
      align: "center",
      width: 125,
      sorter: (a, b) => (yearly(a)?.average ?? -1) - (yearly(b)?.average ?? -1),
      render: (_, line) => cell(yearly(line)),
    },
    {
      title: "Mức theo điểm cả năm",
      key: "level",
      align: "center",
      width: 225,
      render: (_, line) => {
        const row = yearly(line);
        const level = yearLevel(row, kind, config);
        if (level) {
          return <Tag color={level.color}>{level.label}</Tag>;
        }
        return row ? (
          <Tooltip title={`Chưa đủ ${config.min_months} tháng có điểm. Công chức công tác chưa đủ 06 tháng trong năm không xếp loại (khoản 1 Điều 11), trừ trường hợp ở khoản 2.`}>
            <span className="muted">chưa đủ {config.min_months} tháng</span>
          </Tooltip>
        ) : (
          <span className="muted">–</span>
        );
      },
    },
  ];
  if (view === "months" && kind === "month") {
    for (const month of months) {
      columns.push({ title: `T${month}`, key: `m${month}`, align: "center", width: 90, render: (_, line) => cell(line.parts.get(`month:${month}`)) });
    }
  } else {
    columns.push(
      { title: "6 tháng đầu năm", key: "h1", align: "center", width: 170, render: (_, line) => cell(line.parts.get("half:1")) },
      { title: "6 tháng cuối năm", key: "h2", align: "center", width: 180, render: (_, line) => cell(line.parts.get("half:2")) },
    );
    QUARTERS.forEach((label, index) =>
      columns.push({ title: `Quý ${label}`, key: `q${index}`, align: "center", width: 105, render: (_, line) => cell(line.parts.get(`quarter:${index + 1}`)) }),
    );
  }

  return (
    <>
      <PageHead
        title="Tổng hợp kết quả"
        text="Trung bình các kỳ đã chốt theo khoản 3 Điều 17 Nghị định 335/2025/NĐ-CP."
      >
        {everyone && (
          <Select
            allowClear
            placeholder="Cả cơ quan"
            value={unit}
            onChange={(id?: number) => setUnitParam(id === undefined ? null : String(id))}
            options={[...units.values()].filter((item) => !managing.has(item.id)).map((item) => ({ value: item.id, label: item.name }))}
            style={{ width: 260 }}
            aria-label="Đơn vị"
          />
        )}
        <Select
          value={year}
          onChange={(value: number) => setYearParam(String(value))}
          options={years.map((value) => ({ value, label: `Năm ${value}` }))}
          style={{ width: 130 }}
          aria-label="Năm"
        />
      </PageHead>
      <div className="stack">
        <Strip>Chỉ tính các kỳ đã tổng hợp và khóa, kỳ vắng có lý do không tính. Mức theo điểm cả năm chưa phải quyết định xếp loại.</Strip>
        <Panel
          title={`Năm ${year ?? ""}`}
          extra={
            kind === "month" && (
              <Segmented
                value={view}
                onChange={(value) => setViewParam(value === "months" ? "months" : null)}
                options={[
                  { value: "parts", label: "Theo quý" },
                  { value: "months", label: "Theo tháng" },
                ]}
              />
            )
          }
          flush
        >
          <Table
            rowKey={(line) => line.person.id}
            loading={loaded.loading && !loaded.data}
            dataSource={lines}
            columns={columns}
            pagination={pagination("công chức")}
            locale={emptyText("Không có công chức nào")}
            scroll={{ x: view === "months" ? 1700 : 1380 }}
          />
        </Panel>
      </div>
    </>
  );
}
