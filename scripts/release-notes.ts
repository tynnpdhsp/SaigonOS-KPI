// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from "node:fs";

const TAG = /^v(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/;
const HEADING = /^## \[([^\]]+)\]/;
const LINK = /^\[[^\]]+\]: \S+$/;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function version(file: string): string {
  return (JSON.parse(readFileSync(file, "utf8")) as { version: string }).version;
}

const tag = process.argv[2] ?? "";
const wanted = TAG.exec(tag)?.[1] ?? fail(`Tag ${tag || "trống"} không phải là số phiên bản hợp lệ, ví dụ v0.1.0.`);
const lock = JSON.parse(readFileSync("package-lock.json", "utf8")) as { version: string; packages: Record<string, { version?: string }> };
const versions: [string, string | undefined][] = [
  ["package.json", version("package.json")],
  ["package-lock.json", lock.version],
  ["package-lock.json", lock.packages[""]?.version],
  ["saigonos-app.json", version("saigonos-app.json")],
];
for (const [file, found] of versions) {
  if (found !== wanted) {
    fail(`Tag ${tag} không khớp với phiên bản ${found ?? "trống"} trong ${file}.`);
  }
}
let notes: string[] | undefined;
for (const line of readFileSync("CHANGELOG.md", "utf8").split("\n")) {
  const heading = HEADING.exec(line);
  if (heading && notes) {
    break;
  }
  if (heading?.[1] === wanted) {
    notes = [];
  } else if (notes && !LINK.test(line)) {
    notes.push(line);
  }
}
if (!notes) {
  fail(`CHANGELOG.md chưa có mục cho phiên bản ${wanted}.`);
}
process.stdout.write(`${notes.join("\n").trim()}\n`);
