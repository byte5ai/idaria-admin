import { describe, expect, it } from "vitest";

import { FIT_MAX_ZOOM, READABLE_ZOOM, readableViewport } from "./canvas-fit";

const VIEW = { width: 1000, height: 700 };

describe("readableViewport", () => {
  it("centres a small chart and does not enlarge it", () => {
    const viewport = readableViewport(
      { x: 100, y: 50, width: 400, height: 200 },
      VIEW,
    );
    expect(viewport.zoom).toBe(FIT_MAX_ZOOM);
    expect(viewport.x).toBe((1000 - 400) / 2 - 100);
    expect(viewport.y).toBe((700 - 200) / 2 - 50);
  });

  it("shrinks a chart that still fits at reading size", () => {
    const viewport = readableViewport(
      { x: 0, y: 0, width: 1000, height: 700 },
      VIEW,
    );
    expect(viewport.zoom).toBeCloseTo(0.9);
    expect(viewport.x).toBeCloseTo(50);
    expect(viewport.y).toBeCloseTo(35);
  });

  it("stops at reading size and shows a tall chart from its top", () => {
    const viewport = readableViewport(
      { x: 0, y: -60, width: 900, height: 1400 },
      VIEW,
    );
    expect(viewport.zoom).toBe(READABLE_ZOOM);
    // The top edge stands one padding below the view's top.
    expect(viewport.y).toBeCloseTo(700 * 0.05 + 60 * READABLE_ZOOM);
    // Still narrower than the view: centred.
    expect(viewport.x).toBeCloseTo((1000 - 900 * READABLE_ZOOM) / 2);
  });

  it("shows a wide chart from its left", () => {
    const viewport = readableViewport(
      { x: 200, y: 0, width: 3000, height: 300 },
      VIEW,
    );
    expect(viewport.zoom).toBe(READABLE_ZOOM);
    expect(viewport.x).toBeCloseTo(1000 * 0.05 - 200 * READABLE_ZOOM);
  });

  it("survives a chart without extent", () => {
    const viewport = readableViewport(
      { x: 0, y: 0, width: 0, height: 0 },
      VIEW,
    );
    expect(viewport.zoom).toBe(FIT_MAX_ZOOM);
    expect(Number.isFinite(viewport.x)).toBe(true);
  });
});
