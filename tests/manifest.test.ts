// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

interface Manifest {
  name: string;
  version: string;
  roles: { name: string; description: string }[];
}

function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(new URL(`../${file}`, import.meta.url), "utf8")) as T;
}

const manifest = readJson<Manifest>("saigonos-app.json");
const pkg = readJson<{ version: string }>("package.json");

test("manifest names the app kpi with the package version", () => {
  assert.equal(manifest.name, "kpi");
  assert.equal(manifest.version, pkg.version);
});

test("manifest declares the four roles of the app", () => {
  assert.deepEqual(
    manifest.roles.map((role) => role.name),
    ["kpi.cong-chuc", "kpi.truong-phong", "kpi.to-chuc-can-bo", "kpi.lanh-dao"],
  );
});
