// SPDX-License-Identifier: Apache-2.0
import { useCallback, useState } from "react";

export function useQueryParam(name: string): [string | null, (value: string | null) => void] {
  const [value, setValue] = useState(() => new URLSearchParams(location.search).get(name));
  const update = useCallback(
    (next: string | null) => {
      const params = new URLSearchParams(location.search);
      if (next === null) {
        params.delete(name);
      } else {
        params.set(name, next);
      }
      const query = params.toString();
      history.replaceState(null, "", `${location.pathname}${query ? `?${query}` : ""}`);
      setValue(next);
    },
    [name],
  );
  return [value, update];
}
