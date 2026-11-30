import { notFound } from "next/navigation";

import { parseDetailTab } from "@/features/agents/detail/detail-tabs";
import { OrchestratorDetail } from "@/features/agents/detail/orchestrator-detail";
import { middlewareReportsMissing } from "@/lib/middleware-presence";

export default async function OrchestratorPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const slug = decodeURIComponent((await params).slug);
  const { tab } = await searchParams;
  // Before anything streams, so an unknown slug answers 404 (ADR 0160).
  const missing = await middlewareReportsMissing(
    `/v1/operator/agents/${encodeURIComponent(slug)}/graph`,
    ["agent_not_found"],
  );
  if (missing) notFound();
  return <OrchestratorDetail slug={slug} initialTab={parseDetailTab(tab)} />;
}
