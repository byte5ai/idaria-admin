"use client";

import {
  type DependencyList,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { beginResourceLoad, endResourceLoad } from "./resource-activity";

type ResourceState<T> = {
  data: T | undefined;
  error: unknown;
  loading: boolean;
};

export type Resource<T> = ResourceState<T> & {
  reload: () => Promise<void>;
  mutate: (next: T | ((current: T | undefined) => T)) => void;
};

/**
 * Loads one data source in the browser. Sources fail independently: `error`
 * belongs to this source only and the rest of the page keeps working.
 */
export function useResource<T>(
  load: () => Promise<T>,
  deps: DependencyList = [],
): Resource<T> {
  const [state, setState] = useState<ResourceState<T>>({
    data: undefined,
    error: undefined,
    loading: true,
  });
  const latest = useRef(0);
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  const reload = useCallback(async () => {
    const run = ++latest.current;
    setState((current) => ({ ...current, loading: true }));
    beginResourceLoad();
    await loadRef
      .current()
      .then((data) => {
        if (run === latest.current) {
          setState({ data, error: undefined, loading: false });
        }
        return data;
      })
      .catch((error: unknown) => {
        if (run === latest.current) {
          setState((current) => ({ ...current, error, loading: false }));
        }
      })
      .finally(endResourceLoad);
  }, []);

  useEffect(() => {
    // Fetch-on-mount is what this hook is for; the state change is the point.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const mutate = useCallback<Resource<T>["mutate"]>((next) => {
    setState((current) => ({
      ...current,
      data:
        typeof next === "function"
          ? (next as (value: T | undefined) => T)(current.data)
          : next,
    }));
  }, []);

  return { ...state, reload, mutate };
}
