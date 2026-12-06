// SPDX-License-Identifier: Apache-2.0
import { type MouseEvent, useEffect, useMemo, useState } from "react";
import { REPO, VERSION } from "../app/project";
import { BASE, currentPath } from "../app/routes";
import { PublicFooter } from "../components/PublicFooter";
import { login } from "../services/auth";
import { GUIDE_PAGES, guidePage, isGuidePath, renderGuide } from "../utils/guide";

const FOLDER = "../../../docs/user-guide/";
const SOURCES = import.meta.glob<string>("../../../docs/user-guide/*.md", { eager: true, query: "?raw", import: "default" });
const IMAGE_URLS = import.meta.glob<string>("../../../docs/user-guide/images/*.png", {
  eager: true,
  query: "?url",
  import: "default",
});
const LINKS = {
  base: BASE,
  docs: `${REPO}/blob/v${VERSION}/docs/`,
  images: Object.fromEntries(Object.entries(IMAGE_URLS).map(([file, url]) => [file.slice(`${FOLDER}images/`.length), url])),
};
const TITLE = "Hướng dẫn sử dụng";

function scrollToTarget() {
  const target = location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
  if (target) {
    target.scrollIntoView();
  } else {
    window.scrollTo(0, 0);
  }
}

export function Guide({ signedIn }: { signedIn: boolean }) {
  const [path, setPath] = useState(currentPath);
  const page = guidePage(path);
  const html = useMemo(() => renderGuide(SOURCES[`${FOLDER}${page.file}`] ?? "", LINKS), [page.file]);

  useEffect(() => {
    const back = () => setPath(currentPath());
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);

  useEffect(() => {
    document.title = `${page.title} | ${TITLE}`;
    scrollToTarget();
  }, [page.path]);

  function follow(event: MouseEvent<HTMLElement>) {
    const link = (event.target as HTMLElement).closest("a");
    if (!link || link.target || event.ctrlKey || event.metaKey || event.shiftKey) {
      return;
    }
    const next = link.pathname.startsWith(BASE) ? link.pathname.slice(BASE.length).replace(/\/+$/, "") : "";
    if (link.origin !== location.origin || !isGuidePath(next)) {
      return;
    }
    event.preventDefault();
    history.pushState(null, "", `${link.pathname}${link.hash}`);
    if (guidePage(next).path === page.path) {
      scrollToTarget();
    }
    setPath(next);
  }

  return (
    <div className="guide" onClick={follow}>
      <header className="guide-head">
        <div className="portal-inner guide-bar">
          <a className="guide-home" href={BASE}>
            Đánh giá công chức theo KPI
          </a>
          <span className="guide-name">{TITLE}</span>
          {signedIn ? (
            <a className="portal-login" href={BASE}>
              Vào ứng dụng
            </a>
          ) : (
            <button type="button" className="portal-login" onClick={login}>
              Đăng nhập
            </button>
          )}
        </div>
      </header>
      <div className="portal-inner guide-body">
        <nav className="guide-nav" aria-label="Các trang hướng dẫn">
          {GUIDE_PAGES.map((item) => (
            <a
              key={item.path}
              href={`${BASE}${item.path}`}
              className={item.path === page.path ? "active" : undefined}
              aria-current={item.path === page.path ? "page" : undefined}
            >
              {item.title}
            </a>
          ))}
        </nav>
        <article className="guide-article" dangerouslySetInnerHTML={{ __html: html }} />
      </div>
      <PublicFooter />
    </div>
  );
}
