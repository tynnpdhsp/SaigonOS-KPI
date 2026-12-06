// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { GUIDE, GUIDE_PAGES, guidePage, renderGuide } from "../web/src/utils/guide.ts";

const FOLDER = new URL("../docs/user-guide/", import.meta.url);
const DOCS = "https://example.org/docs/";
const LINKS = {
  base: "/apps/kpi/",
  docs: DOCS,
  images: Object.fromEntries(readdirSync(new URL("images/", FOLDER)).map((name) => [name, `/apps/kpi/assets/${name}`])),
};

function render(file: string): string {
  return renderGuide(readFileSync(new URL(file, FOLDER), "utf8"), LINKS);
}

test("every page of the user guide has a page in the app", () => {
  const files = readdirSync(FOLDER).filter((name) => name.endsWith(".md"));
  assert.deepEqual(GUIDE_PAGES.map((page) => page.file).sort(), files.sort());
  assert.equal(guidePage(GUIDE).file, "README.md");
  assert.equal(guidePage(`${GUIDE}/missing`).file, "README.md");
});

test("links of the user guide open a guide page and heading, an image or a document outside the guide", () => {
  const headings = new Map(
    GUIDE_PAGES.map((page) => [page.path, new Set([...render(page.file).matchAll(/<h\d id="([^"]+)"/g)].map((match) => match[1]))]),
  );
  for (const page of GUIDE_PAGES) {
    const html = render(page.file);
    for (const [, href = ""] of html.matchAll(/<a href="([^"]+)"/g)) {
      if (href.startsWith(DOCS)) {
        continue;
      }
      const [path = "", anchor] = href.replace(LINKS.base, "").split("#");
      assert.ok(headings.has(path), `${page.file} trỏ tới ${href}, không phải trang hướng dẫn`);
      if (anchor) {
        assert.ok(headings.get(path)!.has(anchor), `${page.file} trỏ tới mục ${href} không có trong trang`);
      }
    }
    for (const [, src = ""] of html.matchAll(/<img src="([^"]+)"/g)) {
      assert.ok(Object.values(LINKS.images).includes(src), `${page.file} có ảnh ${src} không nằm trong thư mục images`);
    }
  }
});

test("a heading id follows the rule GitHub uses for Vietnamese headings", () => {
  const html = renderGuide("## Giao công việc\n\nXem [mục này](#giao-công-việc).", LINKS);
  assert.match(html, /<h2 id="giao-công-việc">Giao công việc<\/h2>/);
  assert.match(html, /<a href="#giao-công-việc">mục này<\/a>/);
});
