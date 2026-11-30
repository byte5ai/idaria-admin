import { redirectWithQuery, type SearchParams } from "@/lib/legacy-redirect";

/** The core still links to the old channel routing page. */
export default async function LegacyChannelsRedirect({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return redirectWithQuery("/agents/channels", searchParams);
}
