"use client";

import { type RefObject, useEffect, useRef } from "react";

/** How far the light moves at the edge of the window, in px. */
const REACH = 5;
/** Soft follow: the room lags the pointer instead of tracking it. */
const RATE = 2.8;
const SETTLED = 0.002;

/**
 * Moves the room a little against the pointer, on the stage as `--room-x` and
 * `--room-y` for the light and whatever catches it. The cone starts at the top
 * of the stage, so it only ever moves up from there: its resting place is one
 * `REACH` higher, and never leaves a gap above it.
 *
 * @returns where the room stands, from -1 to 1, for layers with their own depth
 */
export function useRoomParallax(
  beam: RefObject<HTMLElement | null>,
  enabled: boolean,
) {
  const room = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const stage = beam.current?.parentElement;
    const mouse = window.matchMedia("(hover: hover) and (pointer: fine)");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!enabled || !stage || !mouse.matches || calm.matches) return undefined;

    const shown = room.current;
    const target = { x: 0, y: 0 };
    let frame = 0;
    let last = 0;

    const publish = () => {
      stage.style.setProperty("--room-x", `${(-shown.x * REACH).toFixed(2)}px`);
      stage.style.setProperty(
        "--room-y",
        `${(-shown.y * REACH - REACH).toFixed(2)}px`,
      );
    };
    const step = (now: number) => {
      const elapsed = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now;
      const ease = 1 - Math.exp(-elapsed * RATE);
      shown.x += (target.x - shown.x) * ease;
      shown.y += (target.y - shown.y) * ease;
      publish();
      const rest = Math.hypot(target.x - shown.x, target.y - shown.y);
      if (rest > SETTLED) {
        frame = requestAnimationFrame(step);
      } else {
        frame = 0;
        last = 0;
      }
    };
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(step);
    };
    const onMove = (event: PointerEvent) => {
      target.x = (event.clientX / window.innerWidth) * 2 - 1;
      target.y = (event.clientY / window.innerHeight) * 2 - 1;
      wake();
    };
    const onLeave = () => {
      target.x = 0;
      target.y = 0;
      wake();
    };

    publish();
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      stage.style.removeProperty("--room-x");
      stage.style.removeProperty("--room-y");
    };
  }, [beam, enabled]);

  return room;
}
