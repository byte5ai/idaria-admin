import { describe, expect, it } from "vitest";

import {
  ALONG_SHIFT,
  alongTreePath,
  askPath,
  type Box,
  CROSS_SHIFT,
  crossTeamPath,
  PEER_IN,
  PEER_OUT,
  PEER_RISE_MAX,
  PEER_RISE_MIN,
  treePath,
} from "./canvas-peer-path";

const card = (x: number, y = 0): Box => ({ x, y, width: 260, height: 120 });

/** The numbers of a path, in order. */
function points(path: string): number[] {
  return [...path.matchAll(/-?\d+(?:\.\d+)?/g)].map(Number);
}

const TURN = 48;

describe("treePath", () => {
  it("runs square from the foot of the lead to the head of the member", () => {
    const { path } = treePath(card(300), card(0, 216), TURN);
    const numbers = points(path);
    expect(numbers.slice(0, 2)).toEqual([430, 120]);
    expect(numbers.slice(-1)).toEqual([216]);
    expect(path).toContain("H ");
    expect(path).not.toContain("C ");
  });

  it("turns at one height for every member of a level", () => {
    const left = treePath(card(300), card(0, 216), TURN);
    const right = treePath(card(300), card(600, 216), TURN);
    expect(left.labelY).toBe(216 - TURN);
    expect(right.labelY).toBe(left.labelY);
  });

  it("is a straight line to a member right below", () => {
    expect(treePath(card(0), card(0, 216), TURN).path).toBe(
      "M 130,120 L 130,216",
    );
  });
});

describe("alongTreePath", () => {
  const lead = card(300);
  const member = card(0, 216);

  it("runs beside the tree's line, from the member up to its lead", () => {
    const up = points(alongTreePath(lead, member, TURN).path);
    expect(up.slice(0, 2)).toEqual([130 - ALONG_SHIFT, 216]);
    expect(up.slice(-1)).toEqual([120]);
  });

  it("never lies on the tree's bar", () => {
    const bar = treePath(lead, member, TURN).labelY;
    const turn = points(alongTreePath(lead, member, TURN).path)[2];
    expect(Math.abs(turn - bar)).toBeGreaterThan(0);
  });
});

describe("askPath", () => {
  it("arcs over the level, from head to head", () => {
    const { path, labelX, labelY } = askPath(card(0), card(300));
    const [fromX, fromY, , pullY, , , toX, toY] = points(path);
    expect([fromX, fromY]).toEqual([130 + PEER_OUT, 0]);
    expect([toX, toY]).toEqual([300 + 130 - PEER_IN, 0]);
    expect(pullY).toBeLessThan(0);
    expect(labelY).toBe(-PEER_RISE_MIN);
    expect(labelX).toBe((fromX + toX) / 2);
  });

  it("keeps the two directions between a pair apart", () => {
    const there = points(askPath(card(0), card(300)).path);
    const back = points(askPath(card(300), card(0)).path);
    expect(new Set([there[0], there[6], back[0], back[6]]).size).toBe(4);
  });

  it("stands further off the longer it spans, up to a limit", () => {
    const near = askPath(card(0), card(300)).labelY;
    const far = askPath(card(0), card(1200)).labelY;
    expect(far).toBeLessThan(near);
    expect(askPath(card(0), card(9000)).labelY).toBe(-PEER_RISE_MAX);
  });

  it("links two levels by their facing edges", () => {
    const down = points(askPath(card(0, 0), card(300, 216)).path);
    expect([down[1], down[7]]).toEqual([120, 216]);
    const up = points(askPath(card(300, 216), card(0, 0)).path);
    expect([up[1], up[7]]).toEqual([216, 120]);
  });
});

describe("crossTeamPath", () => {
  const card = (x: number, y: number): Box => ({
    x,
    y,
    width: 320,
    height: 116,
  });
  /** Every x a vertical run of the path stands on, with its span. */
  const verticals = (path: string) => {
    const numbers = [...path.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(
      (match) => ({ x: Number(match[1]), y: Number(match[2]) }),
    );
    return numbers.flatMap((point, index) => {
      const next = numbers[index + 1];
      return next && Math.abs(next.x - point.x) < 0.01 && next.y !== point.y
        ? [
            {
              x: point.x,
              top: Math.min(point.y, next.y),
              bottom: Math.max(point.y, next.y),
            },
          ]
        : [];
    });
  };
  const crosses = (path: string, box: Box) =>
    verticals(path).some(
      (run) =>
        run.x > box.x &&
        run.x < box.x + box.width &&
        run.top < box.y + box.height &&
        run.bottom > box.y,
    );

  it("leaves the foot of the lead and enters the head of the member", () => {
    const lead = card(0, 0);
    const member = card(720, 212);
    const { path } = crossTeamPath(lead, member, [lead, member]);
    expect(path.startsWith(`M ${160 + CROSS_SHIFT},116`)).toBe(true);
    expect(path.endsWith(`L ${880 - CROSS_SHIFT},212`)).toBe(true);
  });

  it("passes no card on its way down over several levels", () => {
    const lead = card(0, 0);
    const member = card(360, 636);
    const between = [card(200, 212), card(560, 212), card(380, 424)];
    const all = [lead, member, ...between];
    const { path } = crossTeamPath(lead, member, all);
    for (const box of all) expect(crosses(path, box)).toBe(false);
  });

  it("reaches a member that stands higher than the lead", () => {
    const lead = card(0, 600);
    const member = card(720, 212);
    const all = [lead, member, card(360, 212), card(360, 600)];
    const { path } = crossTeamPath(lead, member, all);
    expect(path.endsWith(`L ${880 - CROSS_SHIFT},212`)).toBe(true);
    for (const box of all) expect(crosses(path, box)).toBe(false);
  });
});
