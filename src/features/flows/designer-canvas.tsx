"use client";

import "@xyflow/react/dist/base.css";

import {
  BaseEdge,
  EdgeLabelRenderer,
  type EdgeProps,
  getSmoothStepPath,
  Handle,
  MarkerType,
  type Node,
  type NodeProps,
  Position,
  ReactFlow,
  type ReactFlowProps,
} from "@xyflow/react";
import { useTranslations } from "next-intl";
import { createContext, useContext } from "react";

import { Icon, type IconName } from "@/components/ui";
import { cn } from "@/lib/cn";

import { conditionLabel } from "./condition";
import { shortCron } from "./cron";
import { describeActionId, type StepDraft, type StepKind } from "./graph";

export const TRIGGER_NODE = "__trigger";

export type StepNode = Node<StepDraft, "step">;
export type TriggerNode = Node<Record<string, never>, "trigger">;
export type CanvasNode = StepNode | TriggerNode;

export type CanvasView = {
  triggerKind: string;
  triggerValue: string;
  agentName: (slug: string) => string | undefined;
  roleName: (key: string) => string | undefined;
};

export const CanvasViewContext = createContext<CanvasView>({
  triggerKind: "manual",
  triggerValue: "",
  agentName: () => undefined,
  roleName: () => undefined,
});

const KIND_ICON: Record<StepKind, IconName> = {
  agent: "target",
  action: "play",
  human: "users",
  timer: "clock",
};

function NodeCard({
  icon,
  kind,
  entry,
  title,
  detail,
  selected,
}: {
  icon: IconName;
  kind: string;
  entry?: string;
  title: string;
  detail: string;
  selected?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex w-220 cursor-pointer flex-col gap-4 rounded-control px-12 py-10 text-left shadow-lit",
        selected
          ? "border-[1.5px] border-ink bg-lit"
          : "border border-line-strong bg-surface",
      )}
    >
      <span className="flex items-center gap-6">
        <Icon name={icon} size={13} className="text-meta" />
        <span className="text-11 text-meta">{kind}</span>
        <span className="flex-1" />
        {entry && <span className="text-11 text-meta">{entry}</span>}
      </span>
      <span className="overflow-hidden text-14 font-medium text-ellipsis whitespace-nowrap text-ink">
        {title}
      </span>
      <span className="overflow-hidden font-mono text-11 text-ellipsis whitespace-nowrap text-meta">
        {detail}
      </span>
    </div>
  );
}

// A ring, not a dot: a filled dot belongs to the agent.
const HANDLE =
  "!h-11 !min-h-0 !w-11 !min-w-0 !rounded-pill !border-2 !border-solid !border-meta !bg-ground after:absolute after:-inset-7 after:content-[''] hover:!border-ink";

// Sideways exit of a fallback edge: only the edge itself shows it.
const HIDDEN_HANDLE = "!h-8 !w-8 !min-w-0 !border-0 !opacity-0";

/** Source handle of a fallback edge: it leaves the node sideways. */
export const FALLBACK_HANDLE = "fallback";

function StepNodeView({ data, selected }: NodeProps<StepNode>) {
  const t = useTranslations("workflows");
  const view = useContext(CanvasViewContext);
  const action =
    data.kind === "action" ? describeActionId(data.actionId) : null;
  const ref =
    data.kind === "agent"
      ? data.agentId
      : data.kind === "action"
        ? (action?.label ?? "")
        : data.kind === "human"
          ? data.human.principalRef
          : "";
  const role = data.kind === "human" ? view.roleName(ref) : undefined;
  const title =
    data.kind === "agent"
      ? view.agentName(data.agentId) || data.stepId
      : data.kind === "human"
        ? role
          ? t("designer.human_title", { role })
          : data.human.message.trim() || data.stepId
        : ref || data.stepId;
  return (
    <>
      <Handle type="target" position={Position.Top} className={HANDLE} />
      <NodeCard
        icon={KIND_ICON[data.kind]}
        kind={t(`designer.kind_${data.kind}`)}
        entry={data.isEntry ? t("designer.entry") : undefined}
        title={title}
        detail={[
          data.stepId,
          ref || "–",
          action?.isMcp ? t("designer.mcp") : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        selected={selected}
      />
      <Handle type="source" position={Position.Bottom} className={HANDLE} />
      <Handle
        id={FALLBACK_HANDLE}
        type="source"
        position={Position.Right}
        isConnectable={false}
        className={HIDDEN_HANDLE}
      />
    </>
  );
}

function TriggerNodeView() {
  const t = useTranslations("workflows");
  const { triggerKind, triggerValue } = useContext(CanvasViewContext);
  const short = triggerKind === "cron" ? shortCron(triggerValue, t) : null;
  return (
    <>
      <NodeCard
        icon="clock"
        kind={t("designer.trigger")}
        title={
          short ??
          (t.has(`trigger.${triggerKind}`)
            ? t(`trigger.${triggerKind}`)
            : triggerKind)
        }
        detail={[triggerKind, triggerValue].filter(Boolean).join(" · ")}
      />
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className={HANDLE}
      />
    </>
  );
}

export type EdgeData = { guard: string; fallback?: string };

function LabeledEdge({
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
}: EdgeProps) {
  const t = useTranslations("workflows");
  const [path] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 20,
  });
  const edge = data as EdgeData | undefined;
  const guard = edge?.guard ?? "";
  const label =
    edge?.fallback ??
    (guard.trim() ? (conditionLabel(guard) ?? t("designer.guard_set")) : null);
  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        style={{
          stroke: selected ? "var(--ink)" : "var(--line-strong)",
          strokeWidth: 1.5,
        }}
      />
      {label && (
        <EdgeLabelRenderer>
          <span
            style={{
              transform: `translate(${targetX + 10}px, ${targetY - (edge?.fallback ? 60 : 28)}px)`,
            }}
            className="absolute rounded-small bg-ground px-4 py-1 font-mono text-11 text-text"
          >
            {label}
          </span>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

const NODE_TYPES = { step: StepNodeView, trigger: TriggerNodeView };
const EDGE_TYPES = { labeled: LabeledEdge };

export const EDGE_DEFAULTS = {
  type: "labeled",
  markerEnd: {
    type: MarkerType.ArrowClosed,
    color: "var(--line-strong)",
    width: 14,
    height: 14,
  },
};

/** The dotted canvas of the board around React Flow. */
export function WorkflowCanvas(
  props: ReactFlowProps<CanvasNode> & {
    readOnly?: boolean;
    heightClass?: string;
  },
) {
  const { readOnly, heightClass = "h-560", ...flow } = props;
  return (
    <div className="overflow-x-auto">
      <div
        className={cn(
          "relative box-content overflow-hidden rounded-panel border border-line bg-ground [background-image:radial-gradient(var(--line)_1px,_transparent_1px)] [background-size:20px_20px]",
          !readOnly && "min-w-760",
          heightClass,
        )}
      >
        <ReactFlow<CanvasNode>
          nodeTypes={NODE_TYPES}
          edgeTypes={EDGE_TYPES}
          proOptions={{ hideAttribution: true }}
          // xyflow 13 follows the OS colour scheme by default and would paint
          // its dark background over ours; the app themes the canvas itself.
          forceColorMode="light"
          minZoom={0.4}
          maxZoom={1.5}
          deleteKeyCode={null}
          nodesDraggable={!readOnly}
          nodesConnectable={!readOnly}
          elementsSelectable={!readOnly}
          panOnScroll={false}
          preventScrolling={false}
          {...flow}
        />
      </div>
    </div>
  );
}
