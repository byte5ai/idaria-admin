"use client";

import "@xyflow/react/dist/base.css";

import {
  BaseEdge,
  type Edge,
  EdgeLabelRenderer,
  type EdgeProps,
  getBezierPath,
  getSmoothStepPath,
  MarkerType,
  ReactFlow,
  type ReactFlowProps,
} from "@xyflow/react";
import { useTranslations } from "next-intl";
import { createContext, useContext } from "react";

import { cn } from "@/lib/cn";

import type { CanvasEdgeData, CanvasEdgeSpec } from "./canvas-model";
import { type CanvasNode, NODE_TYPES } from "./canvas-nodes";
import { ORG_NODE_TYPES } from "./canvas-org-nodes";

export type CanvasEdge = Edge<CanvasEdgeData, "link">;

const DASH = "5 5";
/** „May use“: a permission, not a route; dotted so it never reads as one. */
const DOTS = "1.5 5";
/** Three short beads on a path that is 100 units long. */
const ACTIVE_BEADS = "5 28.33";

/** A line wears the colour of what it attaches to an agent. */
const KIND_COLOR: Record<CanvasEdgeData["kind"], string> = {
  binding: "var(--category-channel)",
  routing: "var(--category-channel)",
  grant: "var(--category-system)",
  mcp: "var(--category-system)",
  consultation: "var(--category-agent)",
  stack: "var(--line-strong)",
  external: "var(--line-strong)",
  access: "var(--category-channel)",
  entry: "var(--category-channel)",
};

function colorOf(data: CanvasEdgeData): string {
  if (data.kind !== "stack") return KIND_COLOR[data.kind];
  return data.stackSide === "channels" ? KIND_COLOR.binding : KIND_COLOR.grant;
}

/** Ids of the lines something travels on right now. */
export const ActiveEdgesContext = createContext<ReadonlySet<string>>(new Set());

/** Lines the instance derives, or a grant that is switched off. */
function isDashed(data: CanvasEdgeData): boolean {
  return (
    data.kind === "routing" ||
    data.kind === "mcp" ||
    data.kind === "external" ||
    (data.kind === "grant" && data.enabled === false)
  );
}

function LinkEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  selected,
  data,
}: EdgeProps<CanvasEdge>) {
  const t = useTranslations("agent_canvas");
  const to = useTranslations("agent_org");
  const active = useContext(ActiveEdgesContext).has(id);
  const ends = {
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  };
  // Consultations run between cards of one column: steps keep them readable.
  const [path, labelX, labelY] =
    data?.kind === "consultation"
      ? getSmoothStepPath({ ...ends, borderRadius: 20, offset: 26 })
      : getBezierPath(ends);
  const label = !data
    ? null
    : data.kind === "routing"
      ? [
          data.isDefault ? t("edge.default") : null,
          data.ownIdentity ? t("edge.own_identity") : null,
        ]
          .filter(Boolean)
          .join(" · ")
      : data.kind === "grant" && data.enabled === false
        ? t("edge.off")
        : data.kind === "consultation"
          ? // ADR 0379 — without a bot of its own the asked agent answers
            // in the web chat only.
            data.ownChannels?.length === 0
            ? t("edge.consultation_web_only")
            : t("edge.consultation")
          : data.kind === "access"
            ? to("edge.may_use")
            : null;
  const color = selected
    ? "var(--ink)"
    : data
      ? colorOf(data)
      : "var(--line-strong)";
  return (
    <>
      {active && (
        // The line glows in its own colour while something travels it.
        <path
          d={path}
          fill="none"
          className="animate-halo"
          style={{
            stroke: color,
            strokeWidth: 9,
            strokeOpacity: 0.22,
            strokeLinecap: "round",
            pointerEvents: "none",
          }}
        />
      )}
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        style={{
          stroke: color,
          strokeWidth: active ? 3 : selected ? 2 : 1.5,
          strokeOpacity: active || selected ? 1 : 0.8,
          // A line in use reads as one solid lane, derived or not.
          strokeDasharray:
            !active && data?.kind === "access"
              ? DOTS
              : !active && data && isDashed(data)
                ? DASH
                : undefined,
        }}
      />
      {active && (
        // Beads of light run inside the lane, in the direction of travel.
        <path
          d={path}
          fill="none"
          pathLength={100}
          className="animate-line-flow"
          style={{
            stroke: "var(--ground)",
            strokeWidth: 1.5,
            strokeLinecap: "round",
            strokeDasharray: ACTIVE_BEADS,
            pointerEvents: "none",
          }}
        />
      )}
      {label && (
        <EdgeLabelRenderer>
          <span
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            }}
            className={
              selected
                ? "absolute rounded-small bg-ground px-4 py-1 text-11 text-ink"
                : "absolute rounded-small bg-ground px-4 py-1 text-11 text-meta"
            }
          >
            {label}
          </span>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

const EDGE_TYPES = { link: LinkEdge };
const ALL_NODE_TYPES = { ...NODE_TYPES, ...ORG_NODE_TYPES };

/**
 * Room around the graph when it is fitted into view. xyflow 13 reads a bare
 * number as pixels; 5% is what the old `0.12` (legacy units) amounted to.
 */
export const FIT_VIEW_PADDING = "5%";

const ARROW = {
  type: MarkerType.ArrowClosed,
  color: KIND_COLOR.consultation,
  width: 14,
  height: 14,
};

/** A line of the model as React Flow draws it. */
export function toFlowEdge(
  spec: CanvasEdgeSpec,
  selectedId: string | null,
): CanvasEdge {
  return {
    id: spec.id,
    type: "link",
    source: spec.source,
    sourceHandle: spec.sourceHandle,
    target: spec.target,
    targetHandle: spec.targetHandle,
    data: spec.data,
    selected: spec.id === selectedId,
    // Lines of the view say nothing a person could act on.
    // „May use“ is changed under Permissions, where the layers stay apart.
    ...(spec.data.kind === "stack" ||
    spec.data.kind === "external" ||
    spec.data.kind === "entry" ||
    spec.data.kind === "access"
      ? { selectable: false, focusable: false }
      : {}),
    // Who asks whom has a direction; every other line is a plain link.
    ...(spec.data.kind === "consultation" ? { markerEnd: ARROW } : {}),
  };
}

/** What stands above and below the canvas on the page, in px. */
const PAGE_CHROME = 320;

/** The dotted canvas of the workflow designer, here for the agents' links. */
export function AgentCanvas({
  reserve = 0,
  ...props
}: ReactFlowProps<CanvasNode, CanvasEdge> & {
  /** Height in px something below the canvas takes from it. */
  reserve?: number;
}) {
  return (
    <div
      style={
        reserve > 0
          ? { height: `calc(100vh - ${PAGE_CHROME + reserve}px)` }
          : undefined
      }
      className={cn(
        "relative box-content h-[calc(100vh-320px)] overflow-hidden rounded-panel border border-line bg-ground [background-image:radial-gradient(var(--line)_1px,_transparent_1px)] [background-size:20px_20px]",
        reserve > 0 ? "min-h-280" : "min-h-520",
      )}
    >
      <ReactFlow<CanvasNode, CanvasEdge>
        nodeTypes={ALL_NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        proOptions={{ hideAttribution: true }}
        // xyflow 13 follows the OS colour scheme by default and would paint
        // its dark background over ours; the app themes the canvas itself.
        forceColorMode="light"
        minZoom={0.3}
        maxZoom={1.5}
        deleteKeyCode={null}
        zoomOnDoubleClick={false}
        multiSelectionKeyCode={null}
        selectionKeyCode={null}
        fitView
        fitViewOptions={{ padding: FIT_VIEW_PADDING, maxZoom: 1 }}
        {...props}
      />
    </div>
  );
}
