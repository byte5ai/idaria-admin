import { ChatScreen } from "@/features/flows/chat-screen";
import { DesignerScreen } from "@/features/flows/designer-screen";

export default async function WorkflowPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ view?: string; run?: string }>;
}) {
  const { id } = await params;
  const { view, run } = await searchParams;
  if (id === "new" && view === "chat") return <ChatScreen />;
  return <DesignerScreen id={id} runId={run} />;
}
