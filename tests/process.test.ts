// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { sqlFiles } from "./support/database.ts";

interface Node {
  tag: string;
  attributes: Record<string, string>;
  children: Node[];
  text: string;
}

type Box = [number, number, number, number];

const PROCESS = readFileSync(new URL("../processes/assignment.bpmn", import.meta.url), "utf8");
const MANIFEST = JSON.parse(readFileSync(new URL("../saigonos-app.json", import.meta.url), "utf8")) as { processes?: string };
const DRAWN = new Set([
  "startEvent",
  "endEvent",
  "boundaryEvent",
  "userTask",
  "serviceTask",
  "callActivity",
  "exclusiveGateway",
  "sequenceFlow",
]);

function parse(xml: string): Node {
  const root: Node = { tag: "", attributes: {}, children: [], text: "" };
  const stack = [root];
  for (const match of xml.replace(/<\?[\s\S]*?\?>|<!--[\s\S]*?-->/g, "").matchAll(/<(\/?)([\w:]+)([^>]*?)(\/?)>|([^<]+)/g)) {
    const [, closing, tag, rest, empty, text] = match;
    const parent = stack.at(-1)!;
    if (text !== undefined) {
      parent.text += text.trim();
    } else if (closing) {
      stack.pop();
    } else {
      const attributes = Object.fromEntries([...rest!.matchAll(/([\w:]+)="([^"]*)"/g)].map(([, key, value]) => [key!, value!]));
      const node: Node = { tag: tag!.split(":").pop()!, attributes, children: [], text: "" };
      parent.children.push(node);
      if (!empty) {
        stack.push(node);
      }
    }
  }
  return root;
}

function* walk(node: Node): Generator<Node> {
  yield node;
  for (const child of node.children) {
    yield* walk(child);
  }
}

const nodes = [...walk(parse(PROCESS))];
const process = nodes.find((node) => node.tag === "process")!;
const elements = new Map([...walk(process)].filter((node) => DRAWN.has(node.tag)).map((node) => [node.attributes.id!, node]));
const shapes = new Map<string, Box>();
const edges = new Map<string, [number, number][]>();
for (const node of nodes) {
  if (node.tag === "BPMNShape") {
    const bounds = node.children.find((child) => child.tag === "Bounds")!.attributes;
    shapes.set(node.attributes.bpmnElement!, [Number(bounds.x), Number(bounds.y), Number(bounds.width), Number(bounds.height)]);
  } else if (node.tag === "BPMNEdge") {
    edges.set(
      node.attributes.bpmnElement!,
      node.children.filter((child) => child.tag === "waypoint").map((point) => [Number(point.attributes.x), Number(point.attributes.y)]),
    );
  }
}

function onBorder([x, y]: [number, number], [left, top, width, height]: Box): boolean {
  const inside = x >= left - 1 && x <= left + width + 1 && y >= top - 1 && y <= top + height + 1;
  return inside && Math.min(Math.abs(x - left), Math.abs(x - left - width), Math.abs(y - top), Math.abs(y - top - height)) <= 1;
}

function overlap([left, top, width, height]: Box, [otherLeft, otherTop, otherWidth, otherHeight]: Box): boolean {
  return !(left + width <= otherLeft || otherLeft + otherWidth <= left || top + height <= otherTop || otherTop + otherHeight <= top);
}

test("the manifest installs the processes folder with one process per task", () => {
  assert.equal(MANIFEST.processes, "processes");
  assert.equal(process.attributes.id, "kpi.assignment");
  assert.equal(process.attributes["operaton:candidateStarterGroups"], "kpi.cong-chuc,kpi.truong-phong,kpi.to-chuc-can-bo,kpi.lanh-dao");
});

test("every step and flow of the process is drawn so that Cockpit shows it", () => {
  const flows = [...elements.values()].filter((node) => node.tag === "sequenceFlow").map((node) => node.attributes.id!);
  assert.deepEqual([...shapes.keys()].sort(), [...elements.keys()].filter((key) => !flows.includes(key)).sort());
  assert.deepEqual([...edges.keys()].sort(), flows.sort());
  for (const [key, points] of edges) {
    const flow = elements.get(key)!;
    assert.ok(points.length >= 2, key);
    assert.ok(onBorder(points[0]!, shapes.get(flow.attributes.sourceRef!)!), `${key} không bắt đầu trên ${flow.attributes.sourceRef}`);
    assert.ok(onBorder(points.at(-1)!, shapes.get(flow.attributes.targetRef!)!), `${key} không kết thúc trên ${flow.attributes.targetRef}`);
    for (let index = 1; index < points.length; index += 1) {
      const [[x1, y1], [x2, y2]] = [points[index - 1]!, points[index]!];
      assert.ok(x1 === x2 || y1 === y2, `${key} có đoạn chéo`);
    }
  }
});

test("shapes of the process do not overlap, except the timers on their task", () => {
  const attached = new Map(
    [...elements.values()].filter((node) => node.tag === "boundaryEvent").map((node) => [node.attributes.id!, node.attributes.attachedToRef!]),
  );
  const entries = [...shapes];
  for (const [index, [first, box]] of entries.entries()) {
    for (const [second, other] of entries.slice(index + 1)) {
      if (attached.get(first) === second || attached.get(second) === first) {
        continue;
      }
      assert.ok(!overlap(box, other), `${first} đè lên ${second}`);
    }
  }
});

test("steps call functions that are granted only to the workflow role", () => {
  const sql = sqlFiles()
    .map((file) => readFileSync(file, "utf8"))
    .join("\n");
  const functions = nodes.filter((node) => node.tag === "property" && node.attributes.name === "function").map((node) => node.attributes.value!);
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
