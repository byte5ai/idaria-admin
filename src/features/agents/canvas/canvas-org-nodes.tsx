"use client";

import { Handle, type NodeProps, Position } from "@xyflow/react";
import { useTranslations } from "next-intl";
import { useContext, useState } from "react";

import { Status } from "@/components/ui";
import { agentInitials } from "@/features/workbench/chat-send";
import { cn } from "@/lib/cn";

import { AGENT_IN, AGENT_OUT, CONSULT_IN, CONSULT_OUT } from "./canvas-model";
import {
  AccessLine,
  type AgentNode,
  AgentNodeView,
  CanvasViewContext,
  CARD,
  CardAction,
  CardDetail,
  cardFrame,
  CardHead,
  CardTitle,
  CATEGORY,
  type EntryNode,
  HANDLE,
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
        position={Position.Right}
        isConnectable={false}
        className={HIDDEN_HANDLE}
      />
    </>
  );
}

/** A person's card is wider than the other cards (`w-320`). */
const PERSON_CARD = CARD.replace("w-260", "w-320");

/** The picture on a person's card: large enough to know a colleague by. */
const PICTURE = 80;
const PICTURE_FRAME =
  "box-content block h-80 w-80 shrink-0 rounded-control border border-line-strong";

/** An agent's picture, or its initials when it has none or it fails. */
function Picture({ name, url }: { name: string; url: string | null }) {
  const [broken, setBroken] = useState(false);
  if (!url || broken) {
    return (
      <span
        aria-hidden
        className={cn(
          PICTURE_FRAME,
          "flex items-center justify-center bg-surface text-24 font-semibold text-ink",
        )}
      >
        {agentInitials(name)}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- proxied middleware avatar
    <img
      src={url}
      alt=""
      width={PICTURE}
      height={PICTURE}
      draggable={false}
      onError={() => setBroken(true)}
      className={cn(PICTURE_FRAME, "object-cover")}
    />
  );
}

/**
 * An agent in the org chart: a colleague's card with picture, name, role and
 * area, not a configuration node. The tree's lines enter at the head and
 * leave at the foot; what reaches the agent comes from the left, what it
 * reaches leaves to the right.
 */
function PersonNodeView({ id, data, selected }: NodeProps<AgentNode>) {
  const t = useTranslations("agent_canvas");
  const to = useTranslations("agent_org");
  const {
    locked,
    openSettings,
    openPermissions,
    testChat,
    busyAgents,
    focus,
    identities,
  } = useContext(CanvasViewContext);
  const identity = identities.get(data.slug);
  const busy = busyAgents.has(data.slug);
  const role = identity?.shortDescription ?? data.description;
  const place = data.facilitator ? t("node.facilitator") : data.area;
  const ring = cn(HANDLE, CATEGORY.agent.ring);
  return (
    <>
      <Handle
        id={CONSULT_IN}
        type="target"
        position={Position.Top}
        isConnectable={!locked}
        className={ring}
      />
      <Handle
        id={AGENT_IN}
        type="target"
        position={Position.Left}
        isConnectable={!locked}
        className={ring}
      />
      <div
        className={cn(
          PERSON_CARD,
          CATEGORY.agent.bar,
          "flex h-144 gap-14 py-14 pr-12 pl-16",
          cardFrame(selected || focus === data.slug),
          !data.enabled && "opacity-[.55]",
        )}
      >
        <span
          // The agent's own colour, where its identity sets one.
          style={
            identity?.accentColor
              ? { borderColor: identity.accentColor }
              : undefined
          }
          className="h-86 shrink-0 rounded-control border-b-2 border-transparent pb-3"
        >
          <Picture name={data.name} url={identity?.avatarUrl ?? null} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-4">
          <span
            title={data.name}
            className="overflow-hidden text-15 leading-20 font-medium text-ellipsis whitespace-nowrap text-ink"
          >
            {data.name}
          </span>
          <span
            title={role ?? undefined}
            className="line-clamp-3 min-h-48 text-12 leading-16 text-text"
          >
            {role}
          </span>
          <span className="flex items-center gap-6 overflow-hidden text-11 whitespace-nowrap text-meta">
            {place && (
              <span className="overflow-hidden font-medium text-ellipsis text-text">
                {place}
              </span>
            )}
            {busy ? (
              <span className="animate-halo font-medium text-ink">
                {t("node.working")}
              </span>
            ) : !data.enabled ? (
              <Status tone="rest" size={12}>
                {t("node.disabled")}
              </Status>
            ) : data.isDefault ? (
              <span>{t("node.default")}</span>
            ) : null}
          </span>
          <span className="flex items-center gap-2">
            <span className="flex min-w-0 flex-1">
              <AccessLine access={data.access} />
            </span>
            <CardAction
              icon="key"
              label={to("permissions.open")}
              onClick={() => openPermissions(data.slug)}
            />
            {data.enabled && !data.facilitator && (
              <CardAction
                icon="play"
                label={t("node.test_chat")}
                onClick={() => testChat(data.slug)}
              />
            )}
            <CardAction
              icon="dots"
              label={t("node.settings")}
              onClick={() => openSettings(id)}
            />
          </span>
        </span>
      </div>
      <Handle
        id={AGENT_OUT}
        type="source"
        position={Position.Right}
        isConnectable={!locked}
        className={ring}
      />
      <Handle
        id={CONSULT_OUT}
        type="source"
        position={Position.Bottom}
        isConnectable={!locked}
        className={ring}
      />
    </>
  );
}

/** One agent, drawn as a person in the org chart and as a card in the columns. */
function AgentSwitch(props: NodeProps<AgentNode>) {
  const { layout } = useContext(CanvasViewContext);
  return layout === "org" ? (
    <PersonNodeView {...props} />
  ) : (
    <AgentNodeView {...props} />
  );
}

export const ORG_NODE_TYPES = {
  entry: EntryNodeView,
  agent: AgentSwitch,
};
