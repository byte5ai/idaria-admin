import type { FitRect, FitSize, FitViewport } from "./canvas-fit";

/** The four edges of the canvas a card can lie beyond. */
export const SIDES = ["above", "below", "left", "right"] as const;
export type Side = (typeof SIDES)[number];
export type Offscreen = Record<Side, number>;

/** How far one click on a hint moves the view, as a share of it. */
export const SCROLL_SHARE = 0.8;

/**
 * How many cards lie beyond each edge of the view. A card counts once, by
 * its centre, and beyond the upper or lower edge before the sides: the
 * chart is read from top to bottom.
 */
export function offscreenCount(
  cards: readonly FitRect[],
  viewport: FitViewport,
  view: FitSize,
): Offscreen {
  const count: Offscreen = { above: 0, below: 0, left: 0, right: 0 };
  for (const card of cards) {
    const x = (card.x + card.width / 2) * viewport.zoom + viewport.x;
    const y = (card.y + card.height / 2) * viewport.zoom + viewport.y;
    const side: Side | null =
      y > view.height
        ? "below"
        : y < 0
          ? "above"
          : x > view.width
            ? "right"
            : x < 0
              ? "left"
              : null;
    if (side) count[side] += 1;
  }
  return count;
}

/** The view one step further towards `side`, at the same zoom. */
export function scrolledTowards(
  side: Side,
  viewport: FitViewport,
  view: FitSize,
): FitViewport {
  const dx = view.width * SCROLL_SHARE;
  const dy = view.height * SCROLL_SHARE;
  const move: Record<Side, { x: number; y: number }> = {
    above: { x: 0, y: dy },
    below: { x: 0, y: -dy },
    left: { x: dx, y: 0 },
    right: { x: -dx, y: 0 },
  };
  return {
    x: viewport.x + move[side].x,
    y: viewport.y + move[side].y,
    zoom: viewport.zoom,
  };
}
