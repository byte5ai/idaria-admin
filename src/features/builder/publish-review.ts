import type {
  BuilderInstallManifest,
  BuilderInstallOptions,
  InstallFailureReason,
} from "@/lib/core/builder-types";

export type PublishFailure = {
  reason: InstallFailureReason;
  code: string;
  message: string;
  params?: Record<string, string>;
  details?: unknown;
};

export type ManifestChange = "added" | "removed" | "changed";

export type ManifestRow = {
  path: string;
  next?: string;
  previous?: string;
  /** Only set against an installed baseline. */
  change?: ManifestChange;
};

/** Use one unambiguous identity for the whole list. Never collapse duplicates. */
function listKeys(items: unknown[]): string[] | undefined {
  for (const key of ["id", "key"]) {
    const keys = items.map((item) =>
      item && typeof item === "object"
        ? (item as Record<string, unknown>)[key]
        : undefined,
    );
    if (
      keys.every(
        (value): value is string =>
          typeof value === "string" && value.length > 0,
      ) &&
      new Set(keys).size === items.length
    ) {
      return keys;
    }
  }
  return undefined;
}

/** Leaf values keyed by dotted path. Anonymous list entries keep their index. */
export function flattenManifest(
  manifest: Record<string, unknown>,
): Map<string, string> {
  const values = new Map<string, string>();
  const add = (path: string, value: unknown) => {
    if (value && typeof value === "object") {
      if (Array.isArray(value)) {
        if (value.some((item) => item && typeof item === "object")) {
          const keys = listKeys(value);
          value.forEach((item, index) =>
            add(`${path}[${keys?.[index] ?? index}]`, item),
          );
          return;
        }
      } else {
        const entries = Object.entries(value);
        if (entries.length > 0) {
          entries.forEach(([key, child]) =>
            add(path ? `${path}.${key}` : key, child),
          );
          return;
        }
      }
    }
    values.set(
      path,
      typeof value === "string"
        ? value
        : (JSON.stringify(value) ?? String(value)),
    );
  };
  Object.entries(manifest).forEach(([key, value]) => add(key, value));
  return values;
}

/** The draft's manifest, compared with the installed version when there is one. */
export function manifestRows(review: BuilderInstallManifest): ManifestRow[] {
  const after = flattenManifest(review.manifest);
  const before = review.installedManifest
    ? flattenManifest(review.installedManifest)
    : null;
  const paths = [
    ...new Set([...after.keys(), ...(before?.keys() ?? [])]),
  ].sort();
  return paths.map((path) => {
    const next = after.get(path);
    const previous = before?.get(path);
    const row: ManifestRow = { path };
    if (next !== undefined) row.next = next;
    if (!before || previous === next) return row;
    if (previous !== undefined) row.previous = previous;
    row.change =
      previous === undefined
        ? "added"
        : next === undefined
          ? "removed"
          : "changed";
    return row;
  });
}

/** Confirmation covers both sides of the comparison sent to the server. */
export function sameReview(
  a: BuilderInstallManifest,
  b: BuilderInstallManifest,
): boolean {
  return (
    a.fingerprint === b.fingerprint &&
    a.installedVersion === b.installedVersion &&
    a.installedManifestFingerprint === b.installedManifestFingerprint
  );
}

/** What the publish request says the administrator reviewed. */
export function reviewOptions(
  review: BuilderInstallManifest,
  downgrade?: BuilderInstallOptions["downgradeConfirmation"],
): BuilderInstallOptions {
  return {
    review: {
      fingerprint: review.fingerprint,
      installed: {
        version: review.installedVersion,
        manifestFingerprint: review.installedManifestFingerprint,
      },
    },
    ...(downgrade
      ? { allowDowngrade: true, downgradeConfirmation: downgrade }
      : {}),
  };
}

/** Mirror of the middleware's `bumpPatchVersion`: drops a prerelease tag. */
export function bumpPatch(version: string): string | null {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-[A-Za-z0-9.-]+)?$/.exec(version);
  if (!match) return null;
  const [, major, minor, patch] = match;
  return `${major}.${minor}.${Number(patch) + 1}`;
}

/** The draft or the installed version changed after the review. */
export function isReviewStale(failure: PublishFailure): boolean {
  return (
    failure.code === "builder.install_review_stale" ||
    failure.code === "package.install_review_stale"
  );
}

/**
 * The confirmation a refused downgrade needs. Only for the version on screen:
 * a draft that moved on since the refusal has to be reviewed again.
 */
export function downgradeConfirmation(
  failure: PublishFailure,
  reviewedVersion: string,
): BuilderInstallOptions["downgradeConfirmation"] | undefined {
  if (failure.code !== "package.downgrade_blocked") return undefined;
  const { pluginId, fromVersion, toVersion } = failure.params ?? {};
  if (!pluginId || !fromVersion || !toVersion) return undefined;
  if (toVersion !== reviewedVersion) return undefined;
  return { pluginId, fromVersion, toVersion };
}

/** A failure a plain retry cannot fix: the button would only repeat it. */
export function blocksPublish(failure: PublishFailure): boolean {
  return (
    failure.reason === "activation_failed" ||
    failure.code === "package.downgrade_blocked"
  );
}
