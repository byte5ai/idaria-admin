"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type Lazy<T> = T | "loading" | "missing";

export function isLoaded<T>(value: Lazy<T> | undefined): value is T {
  return value !== undefined && value !== "loading" && value !== "missing";
}

/** Keyed, on-demand data. A failed key stays `missing`, until `reset`. */
export function useLazyCache<T>(load: (key: string) => Promise<T>) {
  const [entries, setEntries] = useState<Record<string, Lazy<T>>>({});
  const current = useRef(entries);
  const loadRef = useRef(load);

  useEffect(() => {
    loadRef.current = load;
  });

  const put = useCallback((key: string, value: Lazy<T>) => {
    current.current = { ...current.current, [key]: value };
    setEntries(current.current);
  }, []);

  const ensure = useCallback(
    (key: string) => {
      if (current.current[key] !== undefined) return;
      put(key, "loading");
      void loadRef
        .current(key)
        .then((value) => {
          put(key, value);
          return value;
        })
        .catch(() => put(key, "missing"));
    },
    [put],
  );

  const reset = useCallback(() => {
    current.current = {};
    setEntries({});
  }, []);

  return { entries, ensure, reset };
}
