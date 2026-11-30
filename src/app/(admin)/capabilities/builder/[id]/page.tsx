import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { WorkspaceScreen } from "@/features/builder/workspace-screen";
import { middlewareReportsMissing } from "@/lib/middleware-presence";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("builder");
  return { title: t("title.workspace") };
}

export default async function BuilderDraftPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const id = decodeURIComponent((await params).id);
  // Before anything streams, so an unknown draft answers 404 (ADR 0160).
  const missing = await middlewareReportsMissing(
    `/v1/builder/drafts/${encodeURIComponent(id)}`,
    ["builder.draft_not_found"],
  );
  if (missing) notFound();
  return (
    <Suspense>
      <WorkspaceScreen draftId={id} />
    </Suspense>
  );
}
