// SPDX-License-Identifier: Apache-2.0
import type { ReactNode } from "react";

export function Strip({ tone = "info", children }: { tone?: "info" | "warn" | "error" | "ok"; children: ReactNode }) {
  return <div className={`strip ${tone}`}>{children}</div>;
}
