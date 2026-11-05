import {
  type BulkExcerptMergeDetectResultDto,
  type BulkInconsistencyResultDto,
  type BulkMergeDetectResultDto,
  previewBulkExcerptMergeDetect,
  previewBulkInconsistencyDetect,
  previewBulkMergeDetect,
  runBulkExcerptMergeDetect,
  runBulkInconsistencyDetect,
  runBulkMergeDetect,
} from "@/lib/core/api";

export const MODES = ["inconsistencies", "memories", "excerpts"] as const;
export type Mode = (typeof MODES)[number];

export type IssueStatus = "open" | "resolved" | "dismissed";
export type IssueFilter = IssueStatus | "all";

export const ISSUE_FILTERS: readonly IssueFilter[] = [
  "open",
  "resolved",
  "dismissed",
  "all",
];

export const LIST_LIMIT = 200;

export type BulkResult = {
  scanned: number;
  checked: number;
  created: number;
  skippedNoEmbedding: number;
  failed: number;
  durationMs: number;
};

export type BulkPreview = {
  unchecked: number;
  alreadyChecked: number;
  withoutEmbedding: number;
  detectorAvailable: boolean;
};

export type BulkConfig = {
  preview: () => Promise<BulkPreview>;
  run: (limit: number) => Promise<BulkResult>;
  defaultLimit: number;
  maxLimit: number;
  /** Above this limit the run asks first. */
  confirmAbove: number;
  /** LLM calls per memory; 0 means embeddings only. */
  callsPerItem: number;
};

function fromInconsistency(res: BulkInconsistencyResultDto): BulkResult {
  return { ...res, created: res.inconsistenciesCreated };
}

function fromMerge(res: BulkMergeDetectResultDto): BulkResult {
  return { ...res, created: res.mergeCandidatesCreated };
}

function fromExcerpt(res: BulkExcerptMergeDetectResultDto): BulkResult {
  return { ...res, created: res.excerptMergeCandidatesCreated };
}

export const BULK: Record<Mode, BulkConfig> = {
  inconsistencies: {
    preview: previewBulkInconsistencyDetect,
    run: (limit) => runBulkInconsistencyDetect(limit).then(fromInconsistency),
    defaultLimit: 25,
    maxLimit: 200,
    confirmAbove: 25,
    callsPerItem: 5,
  },
  memories: {
    preview: previewBulkMergeDetect,
    run: (limit) => runBulkMergeDetect(limit).then(fromMerge),
    defaultLimit: 50,
    maxLimit: 500,
    confirmAbove: 100,
    callsPerItem: 0,
  },
  excerpts: {
    preview: previewBulkExcerptMergeDetect,
    run: (limit) => runBulkExcerptMergeDetect(limit).then(fromExcerpt),
    defaultLimit: 50,
    maxLimit: 500,
    confirmAbove: 100,
    callsPerItem: 0,
  },
};

/** Rough price of one detector call, the figure the cost warning quotes. */
export const COST_PER_CALL_USD = 0.004;

/** Newest first within the same rank: the server's order is not guaranteed. */
export function byRank<T>(rank: (item: T) => number) {
  return (a: T, b: T) => rank(b) - rank(a);
}
