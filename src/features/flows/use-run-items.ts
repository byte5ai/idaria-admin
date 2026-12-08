"use client";

import { useState } from "react";

import { useResource } from "@/lib/use-resource";

import { getRunItems } from "./api";
import {
  readRunItemsPage,
  type RunItemsPage,
  type StepOutcome,
} from "./run-model";

export type RunItemsState = {
  /** Undefined until the first page arrives. */
  outcomes: StepOutcome[] | undefined;
  error: unknown;
  loadingMore: boolean;
  hasMore: boolean;
  loadMore: () => void;
  reload: () => void;
};

type MorePages = {
  key: string;
  steps: StepOutcome[];
  /** Undefined: no further page loaded yet, the first page's `next` holds. */
  next: RunItemsPage["next"] | undefined;
};

const EMPTY_PAGE: RunItemsPage = { steps: [], next: null };

/**
 * ADR 0417 — a run's positions and messages, page by page. The kernel never
 * serves all at once; the next page is the operator's choice.
 */
export function useRunItems(
  slug: string,
  runId: string,
  enabled: boolean,
): RunItemsState {
  const key = `${slug}:${runId}:${String(enabled)}`;
  const first = useResource(
    () =>
      enabled
        ? getRunItems(slug, runId).then(readRunItemsPage)
        : Promise.resolve(EMPTY_PAGE),
    [slug, runId, enabled],
  );
  const [more, setMore] = useState<MorePages>({
    key,
    steps: [],
    next: undefined,
  });
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<unknown>(undefined);

  const extra: MorePages =
    more.key === key ? more : { key, steps: [], next: undefined };
  const next =
    extra.next !== undefined ? extra.next : (first.data?.next ?? null);

  const loadMore = () => {
    if (!next || loadingMore) return;
    setLoadingMore(true);
    setMoreError(undefined);
    void getRunItems(slug, runId, next)
      .then(readRunItemsPage)
      .then((page) => {
        setMore((earlier) => ({
          key,
          steps: [...(earlier.key === key ? earlier.steps : []), ...page.steps],
          next: page.next,
        }));
        return page;
      })
      .catch((failure: unknown) => setMoreError(failure))
      .finally(() => setLoadingMore(false));
  };

  return {
    outcomes: first.data ? [...first.data.steps, ...extra.steps] : undefined,
    error: first.error ?? moreError,
    loadingMore,
    hasMore: next !== null,
    loadMore,
    reload: () => {
      setMore({ key, steps: [], next: undefined });
      setMoreError(undefined);
      void first.reload();
    },
  };
}
