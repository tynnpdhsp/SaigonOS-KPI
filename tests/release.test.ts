// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, test } from "node:test";

const SCRIPT = fileURLToPath(new URL("../scripts/release-notes.ts", import.meta.url));
const CHANGELOG = `# Nhật ký thay đổi

## [Chưa phát hành]

## [1.2.0] - 2026-12-01

### Thêm

- Tính năng mới.

## [1.1.0] - 2026-11-01

### Sửa

- Lỗi cũ.

[Chưa phát hành]: https://github.com/example/app/compare/v1.2.0...HEAD
[1.2.0]: https://github.com/example/app/releases/tag/v1.2.0
`;

let folder: string;

function project(version: string, changelog = CHANGELOG): void {
  const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;
  writeFileSync(join(folder, "package.json"), json({ name: "app", version }));
  writeFileSync(join(folder, "package-lock.json"), json({ name: "app", version, packages: { "": { name: "app", version } } }));
  writeFileSync(join(folder, "saigonos-app.json"), json({ name: "app", version }));
  writeFileSync(join(folder, "CHANGELOG.md"), changelog);
}

function notes(tag: string): { status: number | null; stdout: string; stderr: string } {
  return spawnSync(process.execPath, [SCRIPT, tag], { cwd: folder, encoding: "utf8" });
}

before(() => {
  folder = mkdtempSync(join(tmpdir(), "kpi-release-"));
});

after(() => {
  rmSync(folder, { recursive: true, force: true });
});

test("release notes are the changelog section of the tag without link definitions", () => {
  project("1.2.0");
  const result = notes("v1.2.0");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "### Thêm\n\n- Tính năng mới.\n");
});

test("a tag that is not a version is refused", () => {
  project("1.2.0");
  const result = notes("1.2.0");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /không phải là số phiên bản hợp lệ/);
});

test("a tag that does not match every version file is refused", () => {
  project("1.1.0");
  const result = notes("v1.2.0");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /không khớp với phiên bản 1\.1\.0 trong package\.json/);
});

test("a version without a changelog section is refused", () => {
  project("1.3.0");
  const result = notes("v1.3.0");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /CHANGELOG\.md chưa có mục cho phiên bản 1\.3\.0/);
});
