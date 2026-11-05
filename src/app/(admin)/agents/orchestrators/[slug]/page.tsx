import { parseDetailTab } from "@/features/agents/detail/detail-tabs";
import { OrchestratorDetail } from "@/features/agents/detail/orchestrator-detail";

export default async function OrchestratorPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { slug } = await params;
  const { tab } = await searchParams;
  return (
    <OrchestratorDetail
      slug={decodeURIComponent(slug)}
      initialTab={parseDetailTab(tab)}
    />
  );
}
