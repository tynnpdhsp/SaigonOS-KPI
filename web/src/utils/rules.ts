// SPDX-License-Identifier: Apache-2.0
import type { Rule } from "antd/es/form";

export function reasonRule(min: number, label: string, required = true): Rule {
  return {
    validator: async (_, value?: string) => {
      const text = (value ?? "").trim();
      if (!text && !required) {
        return;
      }
      if (text.length < min) {
        throw new Error(`${label} dài ít nhất ${min} ký tự, hiện có ${text.length} ký tự`);
      }
    },
  };
}
