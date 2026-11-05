import { TopicDetailScreen } from "@/features/knowledge/topics/topic-detail-screen";

export default async function TopicPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <TopicDetailScreen id={decodeURIComponent(id)} />;
}
