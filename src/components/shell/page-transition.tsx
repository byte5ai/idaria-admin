"use client";

import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";

import { pendingResourceLoads } from "@/lib/resource-activity";

import { DUST_GUST, type DustGust } from "./dust-field";

/** Keep in step with `route-out` and its stagger in globals.css. */
const LEAVE_MS = 170;
/** Top speed of `route-out`: 8 px in 110 ms, ease-in. */
const LEAVE_SPEED = 125;
/** How long a page may stay hidden for its first data. Then skeletons show. */
const HOLD_LIMIT_MS = 500;
/** A navigation that never lands must not leave the page hidden. */
const LEAVE_LIMIT_MS = 4000;

const ENTER_MS = 380;
/** Top speed of the arrival: 14 px in `ENTER_MS`, `EASE_LIGHT`. */
const ENTER_SPEED = 166;
const ENTER_STEP_MS = 45;
const ENTER_STEPS = 6;
const EASE_LIGHT = "cubic-bezier(.22,1,.36,1)";

const NON_APP_PATHS = ["/p/", "/bot-api/", "/health"];

function routeTarget(event: MouseEvent): URL | null {
  const modified =
    event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
  if (event.defaultPrevented || event.button !== 0 || modified) return null;
  if (!(event.target instanceof Element)) return null;
  const anchor = event.target.closest<HTMLAnchorElement>("a[href]");
  if (!anchor || anchor.hasAttribute("download")) return null;
  if (anchor.target && anchor.target !== "_self") return null;
  const url = new URL(anchor.href);
  if (url.origin !== window.location.origin) return null;
  if (url.pathname === window.location.pathname) return null;
  if (NON_APP_PATHS.some((path) => url.pathname.startsWith(path))) return null;
  return url;
}

function beamOf(node: HTMLElement) {
  return node
    .closest("[data-cone-stage]")
    ?.querySelector<HTMLElement>("[data-cone-beam]");
}

/** Sends the cone to a new place. The shader picks it and stays there. */
function moveBeam(node: HTMLElement) {
  const beam = beamOf(node);
  if (beam) beam.dataset.coneMove = String(performance.now());
}

/** The new page's title stands now: the cone must reach it, not the old one. */
function checkBeam(node: HTMLElement) {
  const beam = beamOf(node);
  if (beam) beam.dataset.coneCheck = String(performance.now());
}

/** The blocks rise and the air goes with them, in the same moment. */
function stirDust(node: HTMLElement, speed: number) {
  const detail: DustGust = { speed };
  beamOf(node)?.dispatchEvent(new CustomEvent(DUST_GUST, { detail }));
}

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function pageBlocks(node: HTMLElement) {
  return Array.from(node.children).flatMap((column) =>
    Array.from(column.children),
  );
}

/** Runs `done` once a page stands and loads idle two frames, or at the limit. */
function whenSettled(node: HTMLElement, done: () => void) {
  let frame = 0;
  let idleFrames = 0;
  const tick = () => {
    const idle = pendingResourceLoads() === 0 && pageBlocks(node).length > 0;
    idleFrames = idle ? idleFrames + 1 : 0;
    if (idleFrames >= 2) {
      cancel();
      done();
      return;
    }
    frame = requestAnimationFrame(tick);
  };
  const limit = window.setTimeout(() => {
    cancel();
    done();
  }, HOLD_LIMIT_MS);
  const cancel = () => {
    cancelAnimationFrame(frame);
    window.clearTimeout(limit);
  };
  frame = requestAnimationFrame(tick);
  return cancel;
}

function flyIn(node: HTMLElement) {
  if (reducedMotion()) return;
  stirDust(node, ENTER_SPEED);
  pageBlocks(node).forEach((block, index) => {
    block.animate(
      [
        { opacity: 0, transform: "translateY(14px)" },
        { opacity: 1, transform: "none" },
      ],
      {
        duration: ENTER_MS,
        delay: Math.min(index, ENTER_STEPS) * ENTER_STEP_MS,
        easing: EASE_LIGHT,
        fill: "backwards",
      },
    );
  });
}

/**
 * Staggers the page column out and in on a route change. The stage attribute
 * lives on the DOM node, so changing it never re-renders the page.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const stage = useRef<HTMLDivElement>(null);
  // A path, not a flag: Strict Mode runs the effect twice on the first page.
  const shownPath = useRef(pathname);
  const leaveTimers = useRef<number[]>([]);

  useLayoutEffect(() => {
    if (shownPath.current === pathname) return;
    shownPath.current = pathname;
    const node = stage.current;
    if (!node) return;
    // A click has moved the cone already; other navigation has not.
    if (leaveTimers.current.length === 0) moveBeam(node);
    leaveTimers.current.forEach(window.clearTimeout);
    leaveTimers.current = [];
    node.closest("main")?.scrollTo(0, 0);
    node.dataset.routeStage = "hold";
    return whenSettled(node, () => {
      delete node.dataset.routeStage;
      checkBeam(node);
      flyIn(node);
    });
  }, [pathname]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const url = routeTarget(event);
      const node = stage.current;
      if (!url || !node || reducedMotion()) return;
      // Link skips its own navigation; its onClick handlers still run.
      event.preventDefault();
      leaveTimers.current.forEach(window.clearTimeout);
      node.dataset.routeStage = "out";
      moveBeam(node);
      stirDust(node, LEAVE_SPEED);
      leaveTimers.current = [
        window.setTimeout(
          () => router.push(url.pathname + url.search + url.hash),
          LEAVE_MS,
        ),
        window.setTimeout(() => {
          delete node.dataset.routeStage;
        }, LEAVE_LIMIT_MS),
      ];
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [router]);

  return <div ref={stage}>{children}</div>;
}
