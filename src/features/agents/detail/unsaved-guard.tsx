"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

/**
 * A pane of the detail page reports unsaved input here. Only the active tab
 * is mounted, so leaving it throws the pane's local state away; the page asks
 * first, and the browser asks before the page itself is left.
 */
export type ReportUnsaved = (key: string, dirty: boolean) => void;

export const UnsavedChangesContext = createContext<ReportUnsaved | null>(null);

/** Report this pane's dirty flag while it is mounted. */
export function useReportUnsaved(key: string, dirty: boolean): void {
  const report = useContext(UnsavedChangesContext);
  useEffect(() => {
    if (report === null) return undefined;
    report(key, dirty);
    return () => report(key, false);
  }, [report, key, dirty]);
}

/** The page side: which panes are dirty, plus the browser's leave prompt. */
export function useUnsavedTracker() {
  const dirtyKeys = useRef<ReadonlySet<string>>(new Set());
  const [anyDirty, setAnyDirty] = useState(false);

  const report = useCallback<ReportUnsaved>((key, dirty) => {
    const next = new Set(dirtyKeys.current);
    if (dirty) next.add(key);
    else next.delete(key);
    dirtyKeys.current = next;
    setAnyDirty(next.size > 0);
  }, []);

  useEffect(() => {
    if (!anyDirty) return undefined;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [anyDirty]);

  const hasUnsaved = useCallback(() => dirtyKeys.current.size > 0, []);
  const clear = useCallback(() => {
    dirtyKeys.current = new Set();
    setAnyDirty(false);
  }, []);

  return { report, hasUnsaved, clear };
}
