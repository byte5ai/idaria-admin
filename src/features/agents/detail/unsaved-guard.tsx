"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import { guardedNavigation } from "./leave-guard";

/**
 * A pane of the detail page reports unsaved input here. Only the active tab
 * is mounted, so leaving it throws the pane's local state away; the page asks
 * first, and the browser asks before the page itself is left. An in-app link
 * (sidebar, breadcrumb, any `<a>`) is held back until the person decides.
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
  const router = useRouter();
  const dirtyKeys = useRef<ReadonlySet<string>>(new Set());
  const [anyDirty, setAnyDirty] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);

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

  // Next's <Link> and the shell's page transition (a capturing listener on
  // the document) both navigate on click. A capturing listener on the window
  // runs before either and can hold the navigation back.
  useEffect(() => {
    if (!anyDirty) return undefined;
    const onClick = (event: MouseEvent) => {
      const anchor =
        event.target instanceof Element ? event.target.closest("a") : null;
      if (!anchor) return;
      const href = guardedNavigation(
        event,
        {
          href: anchor.getAttribute("href") ?? "",
          target: anchor.getAttribute("target"),
          download: anchor.hasAttribute("download"),
        },
        window.location,
      );
      if (href === null) return;
      event.preventDefault();
      event.stopPropagation();
      setPendingHref(href);
    };
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, [anyDirty]);

  const hasUnsaved = useCallback(() => dirtyKeys.current.size > 0, []);
  const clear = useCallback(() => {
    dirtyKeys.current = new Set();
    setAnyDirty(false);
  }, []);

  const stay = useCallback(() => setPendingHref(null), []);
  const leave = useCallback(() => {
    if (pendingHref === null) return;
    clear();
    setPendingHref(null);
    router.push(pendingHref);
  }, [clear, pendingHref, router]);

  return { report, hasUnsaved, clear, pendingHref, stay, leave };
}
