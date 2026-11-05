import { redirect } from "next/navigation";

/** The OAuth broker of the core returns to `/store/<id>?connected=…`. */
export default async function LegacyStoreRedirect({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { id } = await params;
  const { connected, reason } = await searchParams;
  const query = new URLSearchParams({
    ...(connected ? { connected } : {}),
    ...(reason ? { reason } : {}),
  }).toString();
  redirect(`/capabilities/plugins/${id}${query ? `?${query}` : ""}`);
}
