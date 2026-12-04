"use client";

import {
  useNodes,
  useReactFlow,
  useViewport,
  useViewportStore,
} from "@xyflow/react";
import { useTranslations } from "next-intl";

import { Icon, IconButton } from "@/components/ui";
import { cn } from "@/lib/cn";

import { FIT_VIEW_PADDING, readableViewport } from "./canvas-fit";
import type { CanvasNode } from "./canvas-nodes";
import {
  offscreenCount,
  scrolledTowards,
  type Side,
  SIDES,
} from "./canvas-offscreen";
import { CARD_WIDTH, ORG_AGENT_HEIGHT } from "./canvas-org-layout";

const MOVE_MS = 300;
const ZOOM_MS = 150;

/** Which way the arrow of a count points. */
const HINT_TURN: Record<Side, string> = {
  above: "rotate-180",
  below: "",
  left: "rotate-90",
  right: "-rotate-90",
};

/**
 * What keeps a chart longer than the view findable: buttons to zoom and to
 * fit, and a quiet count of the agents beyond each edge. A click on a count
 * scrolls there. Both stand in the strip under the drawing: a count on the
 * drawing itself would lie on a card's name.
 */
export function CanvasViewAids() {
  const t = useTranslations("agent_canvas");
  const flow = useReactFlow<CanvasNode>();
  const viewport = useViewport();
  const width = useViewportStore((state) => state.width);
  const height = useViewportStore((state) => state.height);
  const view = { width, height };
  const agents = useNodes<CanvasNode>().filter(
    (node) => node.type === "agent" && !node.hidden,
  );
  const hidden =
    width === 0
      ? null
      : offscreenCount(
          agents.map((node) => ({
            ...node.position,
            width: node.measured?.width ?? CARD_WIDTH,
            height: node.measured?.height ?? ORG_AGENT_HEIGHT,
          })),
          viewport,
          view,
        );

  return (
    <span className="flex items-center gap-6">
      {hidden &&
        SIDES.filter((side) => hidden[side] > 0).map((side) => (
          <button
            key={side}
            type="button"
            aria-label={t(`more.${side}_label`, { count: hidden[side] })}
            className="inline-flex h-26 cursor-pointer items-center gap-4 rounded-pill border border-line bg-surface px-10 text-12 text-text transition-colors duration-150 ease-light hover:bg-lit hover:text-ink"
            onClick={() =>
              void flow.setViewport(scrolledTowards(side, viewport, view), {
                duration: MOVE_MS,
              })
            }
          >
            <Icon
              name="chevron-down"
              size={13}
              className={cn(HINT_TURN[side])}
            />
            <span className="tabular-nums">
              {t("more.count", { count: hidden[side] })}
            </span>
          </button>
        ))}
    </span>
  );
}

/**
 * The buttons to zoom and to fit. They stand in a strip of their own under
 * the drawing, so they never lie on a card.
 */
export function CanvasZoomBar() {
  const t = useTranslations("agent_canvas");
  const flow = useReactFlow<CanvasNode>();
  const width = useViewportStore((state) => state.width);
  const height = useViewportStore((state) => state.height);
  const view = { width, height };

  function showReadable() {
    const all = flow.getNodes();
    if (all.length === 0 || width === 0) return;
    void flow.setViewport(readableViewport(flow.getNodesBounds(all), view), {
      duration: MOVE_MS,
    });
  }

  return (
    <div role="group" aria-label={t("zoom.label")} className="flex gap-2">
      <IconButton
        size={26}
        icon="plus"
        label={t("zoom.in")}
        title={t("zoom.in_hint")}
        onClick={() => void flow.zoomIn({ duration: ZOOM_MS })}
      />
      <IconButton
        size={26}
        icon="minus"
        label={t("zoom.out")}
        title={t("zoom.out_hint")}
        onClick={() => void flow.zoomOut({ duration: ZOOM_MS })}
      />
      <IconButton
        size={26}
        icon="fit"
        label={t("zoom.all")}
        title={t("zoom.all")}
        onClick={() =>
          void flow.fitView({
            padding: FIT_VIEW_PADDING,
            maxZoom: 1,
            duration: MOVE_MS,
          })
        }
      />
      <IconButton
        size={26}
        icon="eye"
        label={t("zoom.readable")}
        title={t("zoom.readable")}
        onClick={showReadable}
      />
    </div>
  );
}
