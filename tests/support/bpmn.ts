// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

export interface Node {
  tag: string;
  attributes: Record<string, string>;
  children: Node[];
  text: string;
}

type Box = [number, number, number, number];

const DRAWN = new Set([
  "startEvent",
  "endEvent",
  "boundaryEvent",
  "intermediateCatchEvent",
  "userTask",
  "serviceTask",
  "callActivity",
  "exclusiveGateway",
  "sequenceFlow",
]);

export interface Diagram {
  nodes: Node[];
  process: Node;
  elements: Map<string, Node>;
  shapes: Map<string, Box>;
  edges: Map<string, [number, number][]>;
}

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

export function* walk(node: Node): Generator<Node> {
  yield node;
  for (const child of node.children) {
    yield* walk(child);
  }
}

export function load(name: string): Diagram {
  const nodes = [...walk(parse(readFileSync(new URL(`../../processes/${name}`, import.meta.url), "utf8")))];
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
  return { nodes, process, elements, shapes, edges };
}

function onBorder([x, y]: [number, number], [left, top, width, height]: Box): boolean {
  const inside = x >= left - 1 && x <= left + width + 1 && y >= top - 1 && y <= top + height + 1;
  return inside && Math.min(Math.abs(x - left), Math.abs(x - left - width), Math.abs(y - top), Math.abs(y - top - height)) <= 1;
}

function overlap([left, top, width, height]: Box, [otherLeft, otherTop, otherWidth, otherHeight]: Box): boolean {
  return !(left + width <= otherLeft || otherLeft + otherWidth <= left || top + height <= otherTop || otherTop + otherHeight <= top);
}

export function assertDrawn({ elements, shapes, edges }: Diagram): void {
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
}

export function assertApart({ elements, shapes }: Diagram): void {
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
}

export function stepFunctions({ nodes }: Diagram): string[] {
  return nodes.filter((node) => node.tag === "property" && node.attributes.name === "function").map((node) => node.attributes.value!);
}
