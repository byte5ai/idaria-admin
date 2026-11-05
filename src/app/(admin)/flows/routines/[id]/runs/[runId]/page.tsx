import { RoutineRunScreen } from "@/features/flows/routine-run-screen";

export default async function RoutineRunPage({
  params,
}: {
  params: Promise<{ id: string; runId: string }>;
}) {
  const { id, runId } = await params;
  return <RoutineRunScreen id={id} runId={runId} />;
}
