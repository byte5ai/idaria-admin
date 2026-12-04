import { describe, expect, it } from "vitest";

import {
  type Box,
  PEER_IN,
  PEER_OUT,
  PEER_RISE_MAX,
  PEER_RISE_MIN,
  peerPath,
} from "./canvas-peer-path";

const card = (x: number, y = 0): Box => ({ x, y, width: 260, height: 96 });

/** The numbers of a path: start, two control points, end. */
function points(path: string): number[] {
  return [...path.matchAll(/-?\d+(?:\.\d+)?/g)].map(Number);
}

describe("peerPath", () => {
  it("arcs „may ask“ over the row, from top edge to top edge", () => {
    const { path, labelX, labelY } = peerPath(
      "consultation",
      card(0),
      card(332),
    );
    const [fromX, fromY, , pullY, , , toX, toY] = points(path);
    expect([fromX, fromY]).toEqual([130 + PEER_OUT, 0]);
    expect([toX, toY]).toEqual([332 + 130 - PEER_IN, 0]);
    expect(pullY).toBeLessThan(0);
    expect(labelY).toBe(-PEER_RISE_MIN);
    expect(labelX).toBe((fromX + toX) / 2);
  });

  it("hangs a team under the row", () => {
    const { path, labelY } = peerPath("team", card(0), card(332));
    const [, fromY, , pullY, , , , toY] = points(path);
    expect([fromY, toY]).toEqual([96, 96]);
    expect(pullY).toBeGreaterThan(96);
    expect(labelY).toBe(96 + PEER_RISE_MIN);
  });

  it("keeps the two directions between a pair apart", () => {
    const there = points(peerPath("consultation", card(0), card(332)).path);
    const back = points(peerPath("consultation", card(332), card(0)).path);
    expect(back[0]).toBe(332 + 130 - PEER_OUT);
    expect(back[6]).toBe(130 + PEER_IN);
    expect(new Set([there[0], there[6], back[0], back[6]]).size).toBe(4);
  });

  it("stands further off the longer it spans, up to a limit", () => {
    const near = peerPath("consultation", card(0), card(332)).labelY;
    const far = peerPath("consultation", card(0), card(996)).labelY;
    const farthest = peerPath("consultation", card(0), card(9000)).labelY;
    expect(far).toBeLessThan(near);
    expect(farthest).toBe(-PEER_RISE_MAX);
  });

  it("links two rows by their facing edges", () => {
    const down = points(peerPath("team", card(0, 0), card(332, 152)).path);
    expect([down[1], down[7]]).toEqual([96, 152]);
    const up = points(peerPath("team", card(332, 152), card(0, 0)).path);
    expect([up[1], up[7]]).toEqual([152, 96]);
  });
});
