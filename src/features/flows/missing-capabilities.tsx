"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  Hint,
  Row,
  Select,
  Stack,
  Status,
  TextLink,
  Unfold,
} from "@/components/ui";
import {
  type CatalogEntry,
  searchMcpCatalog,
} from "@/features/mcp/catalog/catalog-api";
import { CatalogMatchCard } from "@/features/mcp/catalog/catalog-card";
import type { ConductorMissingCapability } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { describeActionId } from "./graph";
import { mcpServerOfAction } from "./mcp-pick";

export function MissingCard({
  item,
  connected,
  frozen,
  actions,
  onPick,
  onConnect,
  onReset,
}: {
  item: ConductorMissingCapability;
  connected?: string;
  frozen: boolean;
  actions: readonly string[];
  onPick: (actionId: string) => void;
  /** Opens the inline MCP connect; a server id jumps to that server's tools. */
  onConnect: (serverId?: string) => void;
  onReset: () => void;
}) {
  const t = useTranslations("workflows");
  if (item.kind === "agent") {
    return (
      <Hint>
        {t("chat.missing_agent")} <Code size={13}>{item.ref}</Code>
      </Hint>
    );
  }
  if (connected) {
    return (
      <Row gap={8}>
        <Status tone="ok">{t("chat.connected", { step: item.stepId })}</Status>
        <Code size={13} color="text">
          {describeActionId(connected).label}
        </Code>
        {mcpServerOfAction(connected) && (
          <TextLink
            onClick={() => onConnect(mcpServerOfAction(connected) ?? undefined)}
          >
            {t("chat.mcp_change")}
          </TextLink>
        )}
        <TextLink onClick={onReset}>{t("chat.reset")}</TextLink>
      </Row>
    );
  }
  const plain = (
    <Row gap={8}>
      <Button size={32} disabled={frozen} onClick={() => onConnect()}>
        {t("chat.connect_mcp")}
      </Button>
      {actions.length > 0 && (
        <Select
          searchable
          disabled={frozen}
          className="w-260"
          aria-label={t("chat.pick_tool")}
          placeholder={t("chat.pick_tool")}
          onChange={(actionId: string) => onPick(actionId)}
          options={actions.map((action) => ({
            value: action,
            label: describeActionId(action).label,
            mono: true,
          }))}
        />
      )}
    </Row>
  );
  return (
    <Stack gap={6}>
      <Hint>
        {t("chat.missing_action")} <Code size={13}>{item.ref}</Code>
      </Hint>
      {plain}
    </Stack>
  );
}

export type CatalogChoice = "connected" | "skipped";

type Shared = {
  connected: Readonly<Record<string, string>>;
  frozen: boolean;
  actions: readonly string[];
  onPick: (item: ConductorMissingCapability, actionId: string) => void;
  onConnect: (item: ConductorMissingCapability, serverId?: string) => void;
  onReset: (item: ConductorMissingCapability) => void;
};

const queryOf = (item: ConductorMissingCapability) =>
  item.kind === "action" ? item.suggestedQuery.trim().toLowerCase() : "";

/** The refs behind one card, out of the way until asked for. */
function RefDetails({
  items,
}: {
  items: readonly ConductorMissingCapability[];
}) {
  const t = useTranslations("workflows");
  const [open, setOpen] = useState(false);
  return (
    <Stack gap={4}>
      <TextLink
        icon={open ? "minus" : "chevron-down"}
        onClick={() => setOpen((value) => !value)}
      >
        {t("chat.missing_details")}
      </TextLink>
      <Unfold open={open}>
        <Stack gap={2}>
          {items.map((item) => (
            <Code key={`${item.stepId}-${item.ref}`} size={12} color="text">
              {item.ref}
            </Code>
          ))}
        </Stack>
      </Unfold>
    </Stack>
  );
}

/**
 * ADR 0418 — missing capabilities, one card per service: every Pleo action
 * the draft lacks is one „Pleo verbinden“, not several technical problems.
 * Without a catalog hit each item keeps its own plain way to connect.
 */
export function MissingCapabilities({
  items,
  choices,
  catalogServers = {},
  onCatalogStart,
  onCatalogSkip,
  ...shared
}: Shared & {
  items: readonly ConductorMissingCapability[];
  choices: Readonly<Record<string, CatalogChoice>>;
  /** Server the catalog wizard connected, per query. */
  catalogServers?: Readonly<Record<string, string>>;
  onCatalogStart: (entry: CatalogEntry, query: string) => void;
  onCatalogSkip: (query: string) => void;
}) {
  const t = useTranslations("workflows");
  const groups = new Map<string, ConductorMissingCapability[]>();
  const single: ConductorMissingCapability[] = [];
  for (const item of items) {
    const query = queryOf(item);
    const open = !shared.connected[item.stepId];
    if (!query || !open || choices[query] === "skipped") {
      single.push(item);
      continue;
    }
    groups.set(query, [...(groups.get(query) ?? []), item]);
  }
  // After the wizard, „connect“ on a step opens that server's tools.
  const card = (item: ConductorMissingCapability, wizardServer?: string) => (
    <MissingCard
      key={`${item.stepId}-${item.ref}`}
      item={item}
      connected={shared.connected[item.stepId]}
      frozen={shared.frozen}
      actions={shared.actions}
      onPick={(actionId) => shared.onPick(item, actionId)}
      onConnect={(serverId) => shared.onConnect(item, serverId ?? wizardServer)}
      onReset={() => shared.onReset(item)}
    />
  );
  return (
    <>
      {[...groups].map(([query, members]) => (
        <Stack key={query} gap={6}>
          <CatalogMatchCard
            query={query}
            steps={members.length}
            connected={choices[query] === "connected"}
            frozen={shared.frozen}
            onConnect={(entry) => onCatalogStart(entry, query)}
            onOther={() => shared.onConnect(members[0]!)}
            onSkip={() => onCatalogSkip(query)}
            unavailable={<Hint>{t("chat.catalog_unavailable")}</Hint>}
            details={<RefDetails items={members} />}
            fallback={
              <>{members.map((item) => card(item, catalogServers[query]))}</>
            }
          />
        </Stack>
      ))}
      {single.map((item) => card(item))}
    </>
  );
}

/** One status line for a service the catalog knows; otherwise a plain count. */
function ServiceLine({ query, count }: { query: string; count: number }) {
  const t = useTranslations("workflows");
  const listing = useResource(() => searchMcpCatalog(query), [query]);
  const entry =
    listing.data?.status === "ok" ? listing.data.entries[0] : undefined;
  if (listing.loading && !listing.data) return null;
  return (
    <Status tone="warn">
      {entry
        ? t("chat.missing_service", { name: entry.name })
        : t("chat.missing_count", { count })}
    </Status>
  );
}

/**
 * The draft pane counts what is missing the way the chat shows it: one line
 * per service, not one per action.
 */
export function MissingSummary({
  items,
  choices,
}: {
  items: readonly ConductorMissingCapability[];
  choices: Readonly<Record<string, CatalogChoice>>;
}) {
  const t = useTranslations("workflows");
  const byQuery = new Map<string, number>();
  let rest = 0;
  for (const item of items) {
    const query = queryOf(item);
    if (
      query &&
      choices[query] !== "skipped" &&
      choices[query] !== "connected"
    ) {
      byQuery.set(query, (byQuery.get(query) ?? 0) + 1);
    } else {
      rest += 1;
    }
  }
  return (
    <>
      {[...byQuery].map(([query, count]) => (
        <ServiceLine key={query} query={query} count={count} />
      ))}
      {rest > 0 && (
        <Status tone="warn">{t("chat.missing_count", { count: rest })}</Status>
      )}
    </>
  );
}
