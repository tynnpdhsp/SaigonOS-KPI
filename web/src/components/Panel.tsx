// SPDX-License-Identifier: Apache-2.0
import { Card } from "antd";
import type { ReactNode } from "react";

interface Props {
  title: ReactNode;
  extra?: ReactNode;
  flush?: boolean;
  children: ReactNode;
}

export function Panel({ title, extra, flush, children }: Props) {
  return (
    <Card
      variant="borderless"
      className="panel"
      title={title}
      extra={extra}
      styles={flush ? { body: { padding: 0 } } : undefined}
    >
      {children}
    </Card>
  );
}
