import { redirectWithQuery, type SearchParams } from "@/lib/legacy-redirect";

/** The core still links to `/store`, e.g. `?connected=error&reason=…`. */
export default async function LegacyStoreIndexRedirect({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return redirectWithQuery("/capabilities/plugins", searchParams);
}
