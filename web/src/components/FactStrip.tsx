// SPDX-License-Identifier: Apache-2.0
import type { CSSProperties, ReactNode } from "react";

export interface Fact {
  label: string;
  value: ReactNode;
  wide?: boolean;
}

export function FactStrip({ items, columns = 4 }: { items: Fact[]; columns?: number }) {
  return (
    <dl className="fact-strip" style={{ "--fact-columns": columns } as CSSProperties}>
      {items.map((item) => (
        <div key={item.label} className={item.wide ? "wide" : undefined}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
