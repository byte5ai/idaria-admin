"use client";

import { useCallback, useSyncExternalStore } from "react";

const HIDDEN_KEY = "omadia.dashboard.onboarding.hidden";
const CASE_KEY = "omadia.dashboard.onboarding.case";

const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Private mode: the choice lasts for this view only.
  }
  listeners.forEach((listener) => listener());
}

function useStored(key: string, fallback: string | null) {
  return useSyncExternalStore(
    subscribe,
    () => read(key) ?? fallback,
    () => fallback,
  );
}

export function useOnboardingHidden() {
  const hidden = useStored(HIDDEN_KEY, null) === "1";
  const setHidden = useCallback((next: boolean) => {
    write(HIDDEN_KEY, next ? "1" : null);
  }, []);
  return [hidden, setHidden] as const;
}

export function useBusinessCase() {
  const caseId = useStored(CASE_KEY, null);
  const setCaseId = useCallback((next: string | null) => {
    write(CASE_KEY, next);
  }, []);
  return [caseId, setCaseId] as const;
}
