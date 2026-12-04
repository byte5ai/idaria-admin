import { describe, expect, it } from "vitest";

import { offscreenCount, scrolledTowards } from "./canvas-offscreen";

const VIEW = { width: 1000, height: 700 };
const card = (x: number, y: number) => ({ x, y, width: 320, height: 116 });

describe("offscreenCount", () => {
  it("counts nothing while every card is in view", () => {
    expect(
      offscreenCount(
        [card(0, 0), card(600, 500)],
        { x: 0, y: 0, zoom: 1 },
        VIEW,
      ),
    ).toEqual({ above: 0, below: 0, left: 0, right: 0 });
  });

  it("counts the cards below and to the right, each once", () => {
    const cards = [card(0, 0), card(0, 800), card(400, 900), card(1200, 100)];
    expect(offscreenCount(cards, { x: 0, y: 0, zoom: 1 }, VIEW)).toEqual({
      above: 0,
      below: 2,
      left: 0,
      right: 1,
    });
  });

  it("follows the view as it scrolls and zooms", () => {
    const cards = [card(0, 0), card(0, 800)];
    expect(offscreenCount(cards, { x: 0, y: -600, zoom: 1 }, VIEW)).toEqual({
      above: 1,
      below: 0,
      left: 0,
      right: 0,
    });
    expect(offscreenCount(cards, { x: 0, y: 0, zoom: 0.5 }, VIEW).below).toBe(
      0,
    );
  });

  it("goes by the centre: a card cut by the edge still counts as seen", () => {
    expect(
      offscreenCount([card(0, 630)], { x: 0, y: 0, zoom: 1 }, VIEW).below,
    ).toBe(0);
    expect(
      offscreenCount([card(0, 650)], { x: 0, y: 0, zoom: 1 }, VIEW).below,
    ).toBe(1);
  });
});

describe("scrolledTowards", () => {
  it("moves most of a view towards the side and keeps the zoom", () => {
    const from = { x: 10, y: 20, zoom: 0.8 };
    expect(scrolledTowards("below", from, VIEW)).toEqual({
      x: 10,
      y: 20 - 560,
      zoom: 0.8,
    });
    expect(scrolledTowards("right", from, VIEW).x).toBe(10 - 800);
    expect(scrolledTowards("above", from, VIEW).y).toBe(20 + 560);
    expect(scrolledTowards("left", from, VIEW).x).toBe(10 + 800);
  });
});
