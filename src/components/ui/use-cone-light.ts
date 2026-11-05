"use client";

import { type RefObject, useEffect, useLayoutEffect } from "react";

/**
 * The page cone behind the content: the login cone at twice its size and
 * mirrored, so it falls from the top left across title and content.
 */
export const CONE_SCALE = 2;
export const CONE_LEFT = -262;
/** Where its edges meet, above the content area. The wedge in globals.css
 * starts here. */
const CONE_APEX_Y = -158.8;
export const CONE_APEX = { x: CONE_LEFT + 498.2, y: CONE_APEX_Y * CONE_SCALE };

/**
 * Exposes a heading like the cone does: `ink` where the light hits it, `text`
 * outside. The light stays put, so the heading changes as the page scrolls.
 */
/** The cone's axis and half width where it ends, 600 px down in its own frame. */
const END = { y: 600, axis: 685, half: 215 };
/** Where the shader's soft edge has its middle, as a share of the half width. */
const EDGE = 0.835;
/** The root swings around the end, so the apex moves further than the root. */
const APEX_SWING = 1 - CONE_APEX_Y / END.y;

/** Lets headings follow the cone: its apex shift and the angles of its edges. */
export function publishCone(stage: HTMLElement, open: number, swing: number) {
  const rise = END.y - CONE_APEX_Y;
  const apex = END.axis + 505.9 + APEX_SWING * swing;
  const angle = (x: number) => (Math.atan2(apex - x, -rise) * 180) / Math.PI;
  const reach = EDGE * open * END.half;
  const edges = [angle(END.axis + reach), angle(END.axis - reach)];
  const from = Math.min(...edges);
  const span = Math.abs(edges[0] - edges[1]);
  stage.style.setProperty(
    "--cone-shift",
    `${-APEX_SWING * swing * CONE_SCALE}px`,
  );
  stage.style.setProperty("--cone-from", `${from}deg`);
  stage.style.setProperty("--cone-span", `${span}deg`);
}

export type ConeAim = { open: number; swing: number };

/** A page change sends the cone somewhere new, within these ranges. */
const SPREAD_MIN = 1;
const SPREAD_MAX = 1.7;
const SWING_MAX = 70;
/** Below this the move would not read as one, in 1440 × 900 px. */
const SWING_STEP = 30;
/** How much of the page title has to stand in the light, in px. */
const TITLE_TOUCH = 48;
/** The idle sway of the shader, so it cannot carry the title out of the light. */
const SWAY_SWING = 14;
const SWAY_OPEN = 0.1;
const AIM_TRIES = 24;

/** The cone's lit span at a height of the stage, in stage px. */
function litSpan(y: number, aim: ConeAim): [number, number] {
  const k = Math.max(y, 0) / CONE_SCALE / END.y;
  const left = 1040 - 570 * k;
  const right = 1130 - 230 * k;
  const axis = (left + right) / 2 + aim.swing * Math.max(1 - k, 0);
  const reach = EDGE * ((right - left) / 2) * aim.open;
  const toStage = (x: number) => CONE_LEFT + (1440 - x) * CONE_SCALE;
  return [toStage(axis + reach), toStage(axis - reach)];
}

/** Where the page title's text stands in the stage, if the page has one. */
function titleBox(stage: Element) {
  const heading = stage.querySelector("main h1");
  if (!heading) return null;
  const range = document.createRange();
  range.selectNodeContents(heading);
  const text = range.getBoundingClientRect();
  if (text.width === 0) return null;
  const area = stage.getBoundingClientRect();
  return {
    left: text.left - area.left,
    right: text.right - area.left,
    middle: text.top + text.height / 2 - area.top,
  };
}

function touches(
  title: NonNullable<ReturnType<typeof titleBox>>,
  aim: ConeAim,
) {
  const need = Math.min(TITLE_TOUCH, title.right - title.left);
  return [-SWAY_SWING, SWAY_SWING].every((sway) => {
    const [from, to] = litSpan(title.middle, {
      open: aim.open - SWAY_OPEN,
      swing: aim.swing + sway,
    });
    return Math.min(to, title.right) - Math.max(from, title.left) >= need;
  });
}

function randomAim(current: number): ConeAim {
  const left = Math.max(current - SWING_STEP + SWING_MAX, 0);
  const right = Math.max(SWING_MAX - current - SWING_STEP, 0);
  const pick = Math.random() * (left + right);
  return {
    open: SPREAD_MIN + Math.random() * (SPREAD_MAX - SPREAD_MIN),
    swing: pick < left ? pick - SWING_MAX : current + SWING_STEP + pick - left,
  };
}

/** Puts the axis on the title: the fallback when no random aim reaches it. */
function aimAtTitle(
  title: NonNullable<ReturnType<typeof titleBox>>,
  open: number,
): ConeAim {
  const [from, to] = litSpan(title.middle, { open, swing: 0 });
  const target = Math.min(title.left + 120, (title.left + title.right) / 2);
  const k = title.middle / CONE_SCALE / END.y;
  const swing = ((from + to) / 2 - target) / CONE_SCALE / Math.max(1 - k, 0.1);
  return { open, swing: Math.max(-SWING_MAX, Math.min(SWING_MAX, swing)) };
}

/**
 * The next place of the cone. Random, but its light always touches the page
 * title: that is what the cone is for. Keeps `keep` if that already does.
 */
export function aimCone(
  stage: Element,
  current: ConeAim,
  keep: boolean,
): ConeAim {
  const title = titleBox(stage);
  if (keep && (!title || touches(title, current))) return current;
  if (!title) return randomAim(current.swing);
  for (let attempt = 0; attempt < AIM_TRIES; attempt += 1) {
    const aim = randomAim(current.swing);
    if (touches(title, aim)) return aim;
  }
  return aimAtTitle(title, SPREAD_MAX);
}

/** How long positions keep following after the content changes. */
const SETTLE_MS = 1200;
const HYDRATION_MS = 500;

/**
 * Tells every glass surface where the cone's apex is, seen from that surface,
 * so its edge can catch the light. Positions change with scrolling, with fly-in
 * and unfolding, and with content arriving, so it follows all of them.
 */
export function useConeEdges(
  beam: RefObject<HTMLElement | null>,
  enabled: boolean,
) {
  useEffect(() => {
    const stage = beam.current?.parentElement;
    const main = stage?.querySelector("main");
    if (!stage || !main) return undefined;
    let frame = 0;
    let until = 0;
    let hydrated = false;
    const sync = () => {
      const area = stage.getBoundingClientRect();
      main.querySelectorAll<HTMLElement>(".glass, .glass-lit").forEach((el) => {
        const box = el.getBoundingClientRect();
        el.style.setProperty(
          "--edge-x",
          `${area.left + CONE_APEX.x - box.left}px`,
        );
        el.style.setProperty(
          "--edge-y",
          `${area.top + CONE_APEX.y - box.top}px`,
        );
      });
    };
    const tick = (now: number) => {
      sync();
      frame = now < until ? requestAnimationFrame(tick) : 0;
    };
    const follow = (ms = 0) => {
      if (!hydrated) return;
      until = Math.max(until, performance.now() + ms);
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const onScroll = () => follow();
    const settle = () => follow(SETTLE_MS);
    // Page content hydrates after the shell; inline styles before that clash.
    const start = window.setTimeout(() => {
      hydrated = true;
      settle();
    }, HYDRATION_MS);
    window.addEventListener("scroll", onScroll, {
      capture: true,
      passive: true,
    });
    window.addEventListener("resize", settle);
    const mutations = new MutationObserver(settle);
    mutations.observe(main, { childList: true, subtree: true });
    return () => {
      window.clearTimeout(start);
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", settle);
      mutations.disconnect();
    };
  }, [beam, enabled]);
}

export function useConeLight(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const heading = ref.current;
    const stage = heading?.closest("[data-cone-stage]");
    if (!heading || !stage) return undefined;
    const sync = () => {
      const area = stage.getBoundingClientRect();
      const box = heading.getBoundingClientRect();
      const x = area.left + CONE_APEX.x - box.left;
      const y = area.top + CONE_APEX.y - box.top;
      heading.style.setProperty("--cone-x", `${x}px`);
      heading.style.setProperty("--cone-y", `${y}px`);
      heading.dataset.coneLit = "";
    };
    sync();
    // Notices above the title move it without resizing it.
    const observer = new ResizeObserver(sync);
    observer.observe(heading);
    const notices = heading.closest("main")?.firstElementChild;
    if (notices) observer.observe(notices);
    window.addEventListener("scroll", sync, { capture: true, passive: true });
    window.addEventListener("resize", sync);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", sync, { capture: true });
      window.removeEventListener("resize", sync);
    };
  }, [ref]);
}
