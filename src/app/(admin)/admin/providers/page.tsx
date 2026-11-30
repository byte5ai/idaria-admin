import { redirectWithQuery, type SearchParams } from "@/lib/legacy-redirect";

/** The core still links to the old LLM providers page. */
export default async function LegacyProvidersRedirect({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return redirectWithQuery("/system/llm", searchParams);
}
