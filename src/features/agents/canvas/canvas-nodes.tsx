"use client";

import {
  Handle,
  type Node,
  type NodeProps,
  Position,
  useUpdateNodeInternals,
} from "@xyflow/react";
import { useTranslations } from "next-intl";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
} from "react";

import { Icon, type IconName, Status, TextLink } from "@/components/ui";
import { cn } from "@/lib/cn";

import {
  AGENT_IN,
  AGENT_OUT,
  type AgentData,
  CHANNEL_HEAD,
  type ChannelData,
  CONSULT_IN,
  CONSULT_OUT,
  conversationHandle,
  type SystemData,
  visibleConversations,
} from "./canvas-model";

export type ChannelNode = Node<ChannelData, "channel">;
export type AgentNode = Node<AgentData, "agent">;
export type SystemNode = Node<SystemData, "system">;
export type HeadingNode = Node<{ column: HeadingColumn }, "heading">;
export type CanvasNode = ChannelNode | AgentNode | SystemNode | HeadingNode;

export type HeadingColumn = "channels" | "agents" | "systems";

export type CanvasView = {
  /** Channel nodes that list every conversation. */
  expanded: ReadonlySet<string>;
  toggleExpanded: (nodeId: string) => void;
  /** Writes are running: nothing can be drawn. */
  locked: boolean;
  /** Opens the dialog that adds to a column. */
  add: (column: HeadingColumn) => void;
};

export type Category = "channel" | "agent" | "system";

/** One colour per kind of card: its edge, its sign, its rings and its lines. */
export const CATEGORY: Record<
  Category,
  { text: string; bar: string; ring: string; mark: string }
> = {
  channel: {
    text: "text-category-channel",
    bar: "before:bg-category-channel",
    ring: "!border-category-channel",
    mark: "bg-category-channel",
  },
  agent: {
    text: "text-category-agent",
    bar: "before:bg-category-agent",
    ring: "!border-category-agent",
    mark: "bg-category-agent",
  },
  system: {
    text: "text-category-system",
    bar: "before:bg-category-system",
    ring: "!border-category-system",
    mark: "bg-category-system",
  },
};

const COLUMN_CATEGORY: Record<HeadingColumn, Category> = {
  channels: "channel",
  agents: "agent",
  systems: "system",
};

export const CanvasViewContext = createContext<CanvasView>({
  expanded: new Set(),
  toggleExpanded: () => undefined,
  locked: false,
  add: () => undefined,
});

/** Channel types are lower-case keys; people read them as names. */
export function channelTypeLabel(type: string): string {
  return type.charAt(0).toUpperCase() + type.slice(1);
}

// A ring, not a dot: a filled dot belongs to the agent.
const HANDLE =
  "!h-11 !min-h-0 !w-11 !min-w-0 !rounded-pill !border-2 !border-solid !bg-ground after:absolute after:-inset-7 after:content-[''] hover:!border-ink";

// End of a line nobody draws: only the line itself shows it.
const HIDDEN_HANDLE = "!h-8 !w-8 !min-w-0 !border-0 !opacity-0";

// The coloured edge is a stripe inside the card: rings sit on the frame.
const CARD =
  "relative w-260 rounded-control text-left shadow-lit before:absolute before:top-10 before:bottom-10 before:left-0 before:w-3 before:rounded-pill before:content-['']";

function cardFrame(selected: boolean | undefined) {
  return selected
    ? "border-[1.5px] border-ink bg-lit"
    : "border border-line-strong bg-surface";
}

function CardHead({
  icon,
  kind,
  category,
  aside,
}: {
  icon: IconName;
  kind: string;
  category: Category;
  aside?: ReactNode;
}) {
  return (
    <span className="flex items-center gap-6">
      <Icon name={icon} size={13} className={CATEGORY[category].text} />
      <span className={cn("text-11 font-medium", CATEGORY[category].text)}>
        {kind}
      </span>
      <span className="flex-1" />
      {aside}
    </span>
  );
}

function CardTitle({ children }: { children: ReactNode }) {
  return (
    <span className="overflow-hidden text-14 font-medium text-ellipsis whitespace-nowrap text-ink">
      {children}
    </span>
  );
}

function CardDetail({ children }: { children: ReactNode }) {
  return (
    <span className="overflow-hidden font-mono text-11 text-ellipsis whitespace-nowrap text-meta">
      {children}
    </span>
  );
}

function ChannelNodeView({ id, data, selected }: NodeProps<ChannelNode>) {
  const t = useTranslations("agent_canvas");
  const { expanded, toggleExpanded, locked } = useContext(CanvasViewContext);
  const open = expanded.has(id);
  const rows = visibleConversations(data.conversations, open);
  const hidden = data.conversations.length - rows.length;
  // The rings belong to rows: when the rows change, React Flow has to measure
  // them again, or a line to a new row finds no end. Not on mount: the first
  // measurement is React Flow's own, and the initial fit waits for all of it.
  const updateNodeInternals = useUpdateNodeInternals();
  const rowKeys = rows.map((row) => row.key).join("\n");
  const measuredKeys = useRef(rowKeys);
  useEffect(() => {
    if (measuredKeys.current === rowKeys) return;
    measuredKeys.current = rowKeys;
    updateNodeInternals(id);
  }, [id, rowKeys, updateNodeInternals]);
  return (
    <div
      className={cn(
        CARD,
        CATEGORY.channel.bar,
        "flex flex-col",
        cardFrame(selected),
      )}
    >
      <div className="relative flex flex-col gap-4 px-12 py-10">
        <CardHead
          icon="chat"
          category="channel"
          kind={t("node.channel")}
          aside={
            <span className="text-11 text-meta tabular-nums">
              {t("node.conversations", { count: data.conversations.length })}
            </span>
          }
        />
        <CardTitle>{channelTypeLabel(data.channelType)}</CardTitle>
        <Handle
          id={CHANNEL_HEAD}
          type="source"
          position={Position.Right}
          isConnectable={false}
          className={HIDDEN_HANDLE}
        />
      </div>
      {rows.map((row) => (
        <div
          key={row.key}
          title={row.key}
          className="relative flex h-30 items-center gap-8 border-t border-line px-12"
        >
          <span
            className={cn(
              "flex-1 overflow-hidden text-12 text-ellipsis whitespace-nowrap",
              row.stale ? "text-meta" : "text-text",
            )}
          >
            {row.label}
          </span>
          {(row.stale || row.unavailable) && (
            <Status tone="warn" size={12}>
              {t(row.stale ? "node.stale" : "node.unavailable")}
            </Status>
          )}
          <Handle
            id={conversationHandle(row.key)}
            type="source"
            position={Position.Right}
            isConnectable={!locked && !row.stale}
            className={cn(HANDLE, CATEGORY.channel.ring)}
          />
        </div>
      ))}
      {data.conversations.length > rows.length || open ? (
        <button
          type="button"
          className="nodrag nopan flex h-30 cursor-pointer items-center border-t border-line px-12 text-left text-12 text-meta hover:text-ink"
          onClick={() => toggleExpanded(id)}
        >
          {open ? t("node.show_less") : t("node.show_more", { count: hidden })}
        </button>
      ) : null}
    </div>
  );
}

function AgentNodeView({ data, selected }: NodeProps<AgentNode>) {
  const t = useTranslations("agent_canvas");
  const { locked } = useContext(CanvasViewContext);
  // A facilitator keeps its rings: a line to it is refused with the reason.
  const drawable = !locked;
  return (
    <>
      <Handle
        id={CONSULT_IN}
        type="target"
        position={Position.Top}
        isConnectable={drawable}
        className={cn(HANDLE, CATEGORY.agent.ring)}
      />
      <Handle
        id={AGENT_IN}
        type="target"
        position={Position.Left}
        isConnectable={drawable}
        className={cn(HANDLE, CATEGORY.agent.ring)}
      />
      <div
        className={cn(
          CARD,
          CATEGORY.agent.bar,
          "flex flex-col gap-4 px-12 py-10",
          cardFrame(selected),
          !data.enabled && "opacity-[.55]",
        )}
      >
        <CardHead
          icon="target"
          category="agent"
          kind={t(data.facilitator ? "node.facilitator" : "node.agent")}
          aside={
            !data.enabled ? (
              <Status tone="rest" size={12}>
                {t("node.disabled")}
              </Status>
            ) : data.isDefault ? (
              <span className="text-11 text-meta">{t("node.default")}</span>
            ) : null
          }
        />
        <CardTitle>{data.name}</CardTitle>
        <CardDetail>
          {[data.slug, data.model].filter(Boolean).join(" · ")}
        </CardDetail>
      </div>
      <Handle
        id={AGENT_OUT}
        type="source"
        position={Position.Right}
        isConnectable={drawable}
        className={cn(HANDLE, CATEGORY.agent.ring)}
      />
      <Handle
        id={CONSULT_OUT}
        type="source"
        position={Position.Bottom}
        isConnectable={drawable}
        className={cn(HANDLE, CATEGORY.agent.ring)}
      />
    </>
  );
}

function SystemNodeView({ data, selected }: NodeProps<SystemNode>) {
  const t = useTranslations("agent_canvas");
  const { locked } = useContext(CanvasViewContext);
  const isServer = data.type === "mcp_server";
  const kind = isServer
    ? t("node.mcp_server")
    : data.pluginKind && t.has(`plugin_kind.${data.pluginKind}`)
      ? t(`plugin_kind.${data.pluginKind}`)
      : t("node.plugin");
  return (
    <>
      <Handle
        id={AGENT_IN}
        type="target"
        position={Position.Left}
        isConnectable={!locked}
        className={cn(HANDLE, CATEGORY.system.ring)}
      />
      <div
        className={cn(
          CARD,
          CATEGORY.system.bar,
          "flex flex-col gap-4 px-12 py-10",
          cardFrame(selected),
          data.disabled && "opacity-[.55]",
        )}
      >
        <CardHead
          icon={isServer ? "plug" : "puzzle"}
          category="system"
          kind={kind}
          aside={
            data.missing ? (
              <Status tone="warn" size={12}>
                {t("node.package_missing")}
              </Status>
            ) : data.disabled ? (
              <Status tone="rest" size={12}>
                {t("node.disabled")}
              </Status>
            ) : (
              <span className="text-11 text-meta tabular-nums">
                {t("node.agents", { count: data.agents })}
              </span>
            )
          }
        />
        <CardTitle>{data.name}</CardTitle>
        <CardDetail>
          {[data.ref, data.version].filter(Boolean).join(" · ")}
        </CardDetail>
      </div>
    </>
  );
}

function HeadingNodeView({ data }: NodeProps<HeadingNode>) {
  const t = useTranslations("agent_canvas");
  const { add, locked } = useContext(CanvasViewContext);
  return (
    <span className="flex w-260 items-center gap-8 text-12 text-meta">
      <span
        aria-hidden
        className={cn(
          "h-8 w-8 shrink-0 rounded-editor",
          CATEGORY[COLUMN_CATEGORY[data.column]].mark,
        )}
      />
      <span className="flex-1">{t(`column.${data.column}`)}</span>
      {/* The heading itself takes no pointer: only its link does. */}
      <TextLink
        icon="plus"
        className="nodrag nopan pointer-events-auto"
        onClick={locked ? undefined : () => add(data.column)}
      >
        {t(`add.${data.column}`)}
      </TextLink>
    </span>
  );
}

export const NODE_TYPES = {
  channel: ChannelNodeView,
  agent: AgentNodeView,
  system: SystemNodeView,
  heading: HeadingNodeView,
};
