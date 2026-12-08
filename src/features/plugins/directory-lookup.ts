import { ApiError, type DirectoryPerson } from "@/lib/core/api";

/**
 * What the UI knows about a directory person id:
 * - `named`: read, with name and mail;
 * - `gone`: the directory answered 404, the person is no longer in it;
 * - `failed`: the read failed otherwise (network, 5xx, 401); tried again on
 *   the next retry, never cached.
 */
export type PersonLookup =
  | { kind: "named"; name: string; mail: string | null }
  | { kind: "gone" }
  | { kind: "failed" };

/** How many names the recipient list reads at a time. */
export const NAMES_PAGE = 50;

export function lookupOf(person: DirectoryPerson): PersonLookup {
  return {
    kind: "named",
    name: person.displayName,
    mail: person.mail ?? person.upn,
  };
}

/** Only a 404 says the person is gone; anything else is a failed read. */
export function lookupOfError(error: unknown): PersonLookup {
  return error instanceof ApiError && error.status === 404
    ? { kind: "gone" }
    : { kind: "failed" };
}

/** The ids still to read: not yet known, or failed before. */
export function idsToRead(
  wanted: readonly string[],
  known: ReadonlyMap<string, PersonLookup>,
): string[] {
  return wanted.filter((id) => {
    const entry = known.get(id);
    return entry === undefined || entry.kind === "failed";
  });
}

/**
 * The number of active people in the directory (`GET /admin/directory`,
 * one row asked for, `total` read). For the confirmation of a directory
 * grant; a failure is shown as „not known“, not as zero.
 */
export async function countActiveDirectoryPeople(): Promise<number> {
  const path = "/v1/admin/directory?status=active&limit=1";
  const response = await fetch(`/bot-api${path}`, {
    headers: { accept: "application/json" },
    credentials: "include",
    cache: "no-store",
  });
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new ApiError(
      response.status,
      `GET directory count failed: ${String(response.status)}`,
      body,
    );
  }
  const { total } = (await response.json()) as { total?: unknown };
  if (typeof total !== "number" || !Number.isInteger(total) || total < 0) {
    throw new ApiError(500, "directory count: no total in the answer", "");
  }
  return total;
}
