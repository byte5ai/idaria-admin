/**
 * Fitting the org chart into view without shrinking it past reading size.
 * A workforce of fifteen fitted whole leaves names at half size; from this
 * zoom down the chart is shown from its top instead and the rest is reached
 * by scrolling.
 */

/** Names (15 px) and areas (12 px) stay legible down to this zoom. */
export const READABLE_ZOOM = 0.8;
/** Fitting never enlarges cards beyond their drawn size. */
export const FIT_MAX_ZOOM = 1;
/** Room around the chart, as a share of the view (`FIT_VIEW_PADDING`). */
export const FIT_PADDING = 0.05;

/**
 * Room around the graph when it is fitted into view. xyflow 13 reads a bare
 * number as pixels; 5% is what the old `0.12` (legacy units) amounted to.
 */
export const FIT_VIEW_PADDING = "5%";

export type FitRect = { x: number; y: number; width: number; height: number };
export type FitSize = { width: number; height: number };
export type FitViewport = { x: number; y: number; zoom: number };

const clamp = (value: number, low: number, high: number) =>
  Math.min(Math.max(value, low), high);

/** Centred while it fits; from its start once it is longer than the view. */
function offset(start: number, length: number, room: number, zoom: number) {
  const drawn = length * zoom;
  const pad = room * FIT_PADDING;
  return drawn <= room - 2 * pad
    ? (room - drawn) / 2 - start * zoom
    : pad - start * zoom;
}

/**
 * The viewport that shows `bounds` in `view`: whole and centred when that
 * keeps it readable, otherwise at reading size from its top left corner.
 */
export function readableViewport(bounds: FitRect, view: FitSize): FitViewport {
  const room = 1 - 2 * FIT_PADDING;
  const whole = Math.min(
    (view.width * room) / Math.max(bounds.width, 1),
    (view.height * room) / Math.max(bounds.height, 1),
  );
  const zoom = clamp(whole, READABLE_ZOOM, FIT_MAX_ZOOM);
  return {
    x: offset(bounds.x, bounds.width, view.width, zoom),
    y: offset(bounds.y, bounds.height, view.height, zoom),
    zoom,
  };
}
