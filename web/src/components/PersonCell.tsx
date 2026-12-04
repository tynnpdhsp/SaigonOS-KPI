// SPDX-License-Identifier: Apache-2.0
import type { Official } from "../model/types";

export function PersonCell({ official, subtitle }: { official: Official | undefined; subtitle?: string }) {
  if (!official) {
    return null;
  }
  return (
    <div className="person-text">
      <div className="person-name">{official.full_name}</div>
      <div className="person-title">{subtitle ?? official.title}</div>
    </div>
  );
}
