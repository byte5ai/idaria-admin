import { notFound } from "next/navigation";

export default async function DesignPreviewPage({
  params,
}: {
  params: Promise<{ board: string }>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const { board } = await params;
  const loaded = await import(`@design/boards/${board}.tsx`).catch(() => null);
  if (!loaded) notFound();
  const Board = loaded.default;
  return <Board />;
}
