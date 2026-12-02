// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { assertApart, assertDrawn, load, stepFunctions, walk } from "./support/bpmn.ts";
import { sqlFiles } from "./support/database.ts";

const diagram = load("assignment.bpmn");
const { process, elements } = diagram;
const MANIFEST = JSON.parse(readFileSync(new URL("../saigonos-app.json", import.meta.url), "utf8")) as { processes?: string };

test("the manifest installs the processes folder with one process per task", () => {
  assert.equal(MANIFEST.processes, "processes");
  assert.equal(process.attributes.id, "kpi.assignment");
  assert.equal(process.attributes["operaton:candidateStarterGroups"], "kpi.cong-chuc,kpi.truong-phong,kpi.lanh-dao,kpi.cap-tren");
});

test("every step and flow of the process is drawn so that Cockpit shows it", () => {
  assertDrawn(diagram);
});

test("shapes of the process do not overlap, except the timers on their task", () => {
  assertApart(diagram);
});

test("steps call functions that are granted only to the workflow role", () => {
  const sql = sqlFiles()
    .map((file) => readFileSync(file, "utf8"))
    .join("\n");
  const functions = stepFunctions(diagram);
  assert.deepEqual(functions, [
    "kpi.begin_flow",
    "kpi.commit_request",
    "kpi.remind_assignment",
    "kpi.report_overdue",
    "kpi.commit_report",
    "kpi.commit_review",
    "kpi.commit_handling",
  ]);
  const granted = /GRANT EXECUTE ON FUNCTION ([^;]+) TO workflow;/.exec(sql)![1]!;
  for (const name of functions.map((value) => value.replace("kpi.", ""))) {
    assert.ok(sql.includes(`CREATE FUNCTION ${name}(variables jsonb) RETURNS jsonb`), name);
    assert.ok(granted.includes(`${name}(jsonb)`), name);
  }
});

test("each human task belongs to one person, names its task or request and asks only for the outcome", () => {
  const tasks = [...elements.values()].filter((node) => node.tag === "userTask");
  assert.deepEqual(
    tasks.map((node) => [node.attributes.id, node.attributes["operaton:assignee"]]),
    [
      ["decide", "${reviewer}"],
      ["work", "${assignee}"],
      ["review", "${reviewer}"],
      ["handle", "${reviewer}"],
    ],
  );
  for (const node of tasks) {
    const documentation = node.children.find((child) => child.tag === "documentation")!.text;
    assert.match(documentation, node.attributes.id === "decide" ? /^Đề xuất số \$\{request_id\}$/ : /^Công việc số \$\{assignment_id\}$/);
    const fields = [...walk(node)].filter((child) => child.tag === "formField").map((child) => child.attributes.id);
    assert.deepEqual(fields, ["outcome"]);
  }
  const work = elements.get("work")!;
  assert.equal(work.attributes["operaton:dueDate"], "${due}");
});

test("timers keep the task open, and a transfer hands the new task to the same process", () => {
  const timers = [...elements.values()].filter((node) => node.tag === "boundaryEvent");
  assert.deepEqual(
    timers.map((node) => [node.attributes.attachedToRef, node.attributes.cancelActivity, [...walk(node)].find((child) => child.tag === "timeDate")!.text]),
    [
      ["work", "false", "${remind_at}"],
      ["work", "false", "${overdue_at}"],
    ],
  );
  const call = elements.get("transfer")!;
  assert.equal(call.attributes.calledElement, "kpi.assignment");
  assert.deepEqual(
    call.children[0]!.children.map((child) => [child.attributes.source, child.attributes.target]),
    [
      ["new_assignment_id", "assignment_id"],
      ["reviewer", "initiator"],
    ],
  );
});
