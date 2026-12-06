// SPDX-License-Identifier: Apache-2.0
import { Marked } from "marked";

export interface GuidePage {
  file: string;
  path: string;
  title: string;
}

export interface GuideLinks {
  base: string;
  docs: string;
  images: Record<string, string>;
}

export const GUIDE = "guide";

export const GUIDE_PAGES: GuidePage[] = [
  { file: "README.md", path: GUIDE, title: "Hướng dẫn chung" },
  { file: "official.md", path: `${GUIDE}/official`, title: "Công chức" },
  { file: "unit-head.md", path: `${GUIDE}/unit-head`, title: "Trưởng phòng" },
  { file: "personnel.md", path: `${GUIDE}/personnel`, title: "Tổ chức cán bộ" },
  { file: "leader.md", path: `${GUIDE}/leader`, title: "Lãnh đạo" },
  { file: "superior.md", path: `${GUIDE}/superior`, title: "Cấp trên" },
];

export function isGuidePath(path: string): boolean {
  return path === GUIDE || path.startsWith(`${GUIDE}/`);
}

export function guidePage(path: string): GuidePage {
  return GUIDE_PAGES.find((page) => page.path === path) ?? GUIDE_PAGES[0]!;
}

export function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");
}

export function guideHref(href: string, links: GuideLinks): string {
  if (/^(https?:|mailto:|#)/.test(href)) {
    return href;
  }
  const [target = "", anchor] = href.split("#");
  const hash = anchor ? `#${anchor}` : "";
  const page = GUIDE_PAGES.find((item) => item.file === target);
  if (page) {
    return `${links.base}${page.path}${hash}`;
  }
  if (target.startsWith("../")) {
    return `${links.docs}${target.slice(3)}${hash}`;
  }
  return href;
}

function escape(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function renderGuide(markdown: string, links: GuideLinks): string {
  const marked = new Marked({
    renderer: {
      heading({ tokens, depth, text }) {
        return `<h${depth} id="${escape(slug(text))}">${this.parser.parseInline(tokens)}</h${depth}>\n`;
      },
      link({ href, tokens }) {
        const target = guideHref(href, links);
        const outside = /^https?:/.test(target) ? ' target="_blank" rel="noreferrer"' : "";
        return `<a href="${escape(target)}"${outside}>${this.parser.parseInline(tokens)}</a>`;
      },
      image({ href, text }) {
        const name = href.replace(/^images\//, "");
        return `<img src="${escape(links.images[name] ?? href)}" alt="${escape(text)}" loading="lazy">`;
      },
    },
  });
  return marked.parse(markdown, { async: false });
}
