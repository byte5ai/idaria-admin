import { notFound } from "next/navigation";
import type { ComponentType } from "react";

import { MusterAbsicherung } from "./_boards/muster-absicherung";
import { MusterFelder } from "./_boards/muster-felder";
import { MusterStatus } from "./_boards/muster-status";
import { MusterVorgaenge } from "./_boards/muster-vorgaenge";
import { Verhalten } from "./_boards/verhalten";

const BOARDS: Record<string, ComponentType> = {
  "muster-absicherung": MusterAbsicherung,
  "muster-felder": MusterFelder,
  "muster-status": MusterStatus,
  "muster-vorgaenge": MusterVorgaenge,
  verhalten: Verhalten,
};

/** Dev check: the pattern boards rebuilt from the kit, for pixel comparison. */
export default async function DesignKitPage({
  params,
}: {
  params: Promise<{ board: string }>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const { board } = await params;
  if (!Object.hasOwn(BOARDS, board)) notFound();
  const Board = BOARDS[board] as ComponentType;
  return <Board />;
}
