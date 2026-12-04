/**
 * How a line between two agents runs in the org chart. The cards of a row
 * stand side by side, so a line from side to side would run through the
 * cards between them. „May ask“ arcs over the row instead, a team hangs
 * under it: the two never lie on each other.
 */

export type Box = { x: number; y: number; width: number; height: number };

export type PeerPath = { path: string; labelX: number; labelY: number };

/** Where a line leaves and enters, measured from the middle of a card. */
export const PEER_OUT = 70;
export const PEER_IN = 40;
/** How far an arc stands off the row: at least, at most, per px of span. */
export const PEER_RISE_MIN = 26;
export const PEER_RISE_MAX = 84;
const RISE_PER_SPAN = 0.1;
/** A cubic reaches three quarters of the way to its control points. */
const APEX = 0.75;
/** Between two rows: how far a line stands beside the middle of the cards. */
const ROW_SHIFT = 50;

const round = (value: number) => Math.round(value * 10) / 10;

export function peerPath(
  kind: "consultation" | "team",
  source: Box,
  target: Box,
): PeerPath {
  // -1 = the line runs above the cards, 1 = below them.
  const side = kind === "consultation" ? -1 : 1;
  const sourceMid = source.x + source.width / 2;
  const targetMid = target.x + target.width / 2;
  const sameRow = Math.abs(source.y - target.y) < source.height / 2;

  if (sameRow) {
    const direction = targetMid >= sourceMid ? 1 : -1;
    const fromX = sourceMid + direction * PEER_OUT;
    const toX = targetMid - direction * PEER_IN;
    const fromY = side < 0 ? source.y : source.y + source.height;
    const toY = side < 0 ? target.y : target.y + target.height;
    const rise = Math.min(
      PEER_RISE_MAX,
      Math.max(PEER_RISE_MIN, Math.abs(toX - fromX) * RISE_PER_SPAN),
    );
    const pull = (side * rise) / APEX;
    return {
      path: `M ${round(fromX)},${round(fromY)} C ${round(fromX)},${round(fromY + pull)} ${round(toX)},${round(toY + pull)} ${round(toX)},${round(toY)}`,
      labelX: round((fromX + toX) / 2),
      labelY: round((fromY + toY) / 2 + side * rise),
    };
  }

  // Two rows: from the facing edge of one card to the facing edge of the other.
  const down = target.y > source.y;
  const fromX = sourceMid + side * ROW_SHIFT;
  const toX = targetMid + side * ROW_SHIFT;
  const fromY = down ? source.y + source.height : source.y;
  const toY = down ? target.y : target.y + target.height;
  const midY = (fromY + toY) / 2;
  return {
    path: `M ${round(fromX)},${round(fromY)} C ${round(fromX)},${round(midY)} ${round(toX)},${round(midY)} ${round(toX)},${round(toY)}`,
    labelX: round((fromX + toX) / 2),
    labelY: round(midY),
  };
}
