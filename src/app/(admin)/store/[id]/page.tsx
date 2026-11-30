import { notFound, redirect } from "next/navigation";

import { legacyStoreTarget } from "@/features/plugins/legacy-store-target";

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
  const target = legacyStoreTarget(id, { connected, reason });
  if (!target) notFound();
  redirect(target);
}
