// SPDX-License-Identifier: Apache-2.0
import { useEffect, useState } from "react";
import { onMessage } from "../services/realtime";

export function useLiveVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(
    () =>
      onMessage((message) => {
        if ("assignment" in message || "request" in message) {
          setVersion((value) => value + 1);
        }
      }),
    [],
  );
  return version;
}
