// SPDX-License-Identifier: Apache-2.0
import type { CSSProperties, ReactNode } from "react";

export interface Fact {
  label: string;
  value: ReactNode;
  wide?: boolean;
}

export function FactStrip({ items, columns = 4, short }: { items: Fact[]; columns?: number; short?: boolean }) {
  return (
    <dl className={short ? "fact-strip short" : "fact-strip"} style={{ "--fact-columns": columns } as CSSProperties}>
      {items.map((item) => (
        <div key={item.label} className={item.wide ? "wide" : undefined}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
