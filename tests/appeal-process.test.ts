// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { assertApart, assertDrawn, load, stepFunctions, walk } from "./support/bpmn.ts";
import { sqlFiles } from "./support/database.ts";

const diagram = load("appeal.bpmn");
const { process, elements } = diagram;

test("every official with results may start the appeal process, and it waits only for the deadline", () => {
  assert.equal(process.attributes.id, "kpi.appeal");
  assert.equal(process.attributes["operaton:candidateStarterGroups"], "kpi.cong-chuc,kpi.truong-phong,kpi.to-chuc-can-bo,kpi.lanh-dao");
  const start = elements.get("start")!;
  assert.deepEqual(
    [...walk(start)].filter((node) => node.tag === "formField").map((node) => [node.attributes.id, node.attributes.type]),
    [["appeal_id", "long"]],
  );
  assert.deepEqual([...elements.values()].filter((node) => node.tag === "userTask"), []);
  const timer = elements.get("deadline")!;
  assert.equal(timer.tag, "intermediateCatchEvent");
  assert.equal([...walk(timer)].find((node) => node.tag === "timeDate")!.text, "${overdue_at}");
});

test("the appeal process is drawn without overlaps so that Cockpit shows it", () => {
  assertDrawn(diagram);
  assertApart(diagram);
});

test("the appeal steps call functions granted only to the workflow role", () => {
  const sql = sqlFiles()
    .map((file) => readFileSync(file, "utf8"))
    .join("\n");
  const functions = stepFunctions(diagram);
  assert.deepEqual(functions, ["kpi.begin_appeal", "kpi.report_appeal_overdue"]);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION begin_appeal\(jsonb\), report_appeal_overdue\(jsonb\) TO workflow;/);
  for (const name of functions.map((value) => value.replace("kpi.", ""))) {
    assert.ok(sql.includes(`CREATE FUNCTION ${name}(variables jsonb) RETURNS jsonb`), name);
    assert.doesNotMatch(sql, new RegExp(`GRANT EXECUTE ON FUNCTION[^;]*${name}\\(jsonb\\)[^;]*TO kpi_user`), name);
  }
});
