import { redirectWithQuery, type SearchParams } from "@/lib/legacy-redirect";

/** The kernel links owners to `/admin/credentials/asks?ask=<id>`. */
export default async function LegacyCredentialAsksRedirect({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return redirectWithQuery("/access/credentials/asks", searchParams);
}
