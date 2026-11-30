import { notFound } from "next/navigation";

import { UserDetailScreen } from "@/features/access/users/user-detail-screen";
import { middlewareReportsMissing } from "@/lib/middleware-presence";

export default async function UserDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  // Before anything streams, so an unknown user answers 404 (ADR 0160).
  const missing = await middlewareReportsMissing(
    `/v1/admin/users/${encodeURIComponent(decodeURIComponent(id))}`,
    ["admin_users.not_found"],
  );
  if (missing) notFound();
  return <UserDetailScreen id={id} />;
}
