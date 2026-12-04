"use client";

import { Handle, type NodeProps, Position } from "@xyflow/react";
import { useTranslations } from "next-intl";

import { Status } from "@/components/ui";
import { cn } from "@/lib/cn";

import {
  type AreaNode,
  CARD,
  CardDetail,
  cardFrame,
  CardHead,
  CardTitle,
  CATEGORY,
  type EntryNode,
  HIDDEN_HANDLE,
} from "./canvas-nodes";
import { ENTRY_OUT, ENTRY_PREVIEW } from "./canvas-org-model";

/**
 * What starts an agent without a person writing: its triggers or its
 * routines, one card per agent and kind. Read-only here; they are kept on
 * their own pages.
 */
function EntryNodeView({ data, selected }: NodeProps<EntryNode>) {
  const t = useTranslations("agent_org");
  const rest = data.count - Math.min(data.names.length, ENTRY_PREVIEW);
  const preview = [
    ...data.names,
    ...(rest > 0 ? [t("entry.more", { count: rest })] : []),
  ].join(", ");
  return (
    <>
      <div
        title={preview}
        className={cn(
          CARD,
          CATEGORY.channel.bar,
          // Takes the pointer back: a click here is not a click on the canvas.
          "pointer-events-auto flex flex-col gap-4 px-12 py-10",
          cardFrame(selected),
        )}
      >
        <CardHead
          icon={data.kind === "trigger" ? "flag" : "clock"}
          category="channel"
          kind={t(`entry.${data.kind}`, { count: data.count })}
          aside={
            data.paused > 0 ? (
              <Status tone="rest" size={12}>
                {t("entry.paused", { count: data.paused })}
              </Status>
            ) : null
          }
        />
        <CardTitle>{data.agentName}</CardTitle>
        <CardDetail>{preview}</CardDetail>
      </div>
      <Handle
        id={ENTRY_OUT}
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className={HIDDEN_HANDLE}
      />
    </>
  );
}

/**
 * The frame behind the agents of one area. An area orders the workforce; it
 * grants nothing and has no head: agents stay peers (ADRs 0012, 0013).
 */
function AreaNodeView({ data }: NodeProps<AreaNode>) {
  const t = useTranslations("agent_org");
  const title =
    data.grouping === "archetype"
      ? t(
          `area.archetype_${data.key === "facilitator" ? "facilitator" : "standard"}`,
        )
      : (data.name ?? t("area.none"));
  return (
    <div
      style={{ width: data.width, height: data.height }}
      className="pointer-events-none rounded-panel border border-dashed border-line-strong"
    >
      <span className="flex h-36 items-center gap-8 px-16 text-12 text-meta">
        <span className="font-medium text-text">{title}</span>
        <span className="tabular-nums">
          {t("area.count", { count: data.count })}
        </span>
      </span>
    </div>
  );
}

export const ORG_NODE_TYPES = {
  entry: EntryNodeView,
  area: AreaNodeView,
};
