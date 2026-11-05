import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { WorkspaceScreen } from "@/features/builder/workspace-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("builder");
  return { title: t("title.workspace") };
}

export default async function BuilderDraftPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense>
      <WorkspaceScreen draftId={decodeURIComponent(id)} />
    </Suspense>
  );
}
