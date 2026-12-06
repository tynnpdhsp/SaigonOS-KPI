// SPDX-License-Identifier: Apache-2.0
import { REPO, VERSION } from "../app/project";

export function PublicFooter() {
  return (
    <footer className="portal-foot">
      <div className="portal-inner">
        <span>Phần mềm nguồn mở, giấy phép Apache-2.0</span>
        <span className="portal-foot-links">
          <a href={REPO} target="_blank" rel="noreferrer">
            Truy cập mã nguồn
          </a>
          <span>Phiên bản {VERSION}</span>
        </span>
      </div>
    </footer>
  );
}
