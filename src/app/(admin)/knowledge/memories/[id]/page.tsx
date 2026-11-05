import { MemoryDetailScreen } from "@/features/knowledge/memories/memory-detail-screen";

export default async function MemoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <MemoryDetailScreen id={decodeURIComponent(id)} />;
}
