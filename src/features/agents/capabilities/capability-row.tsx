"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";

import { Button, Mono, Status, TextLink } from "@/components/ui";
import type { PluginCatalogEntryDto } from "@/lib/core/agents";

import type { Program } from "../create/create-logic";
import {
  dependencyNeedsAction,
  type PluginDependency,
} from "../detail/plugin-dependency";
import { PluginDependencyLines } from "../detail/plugin-dependency-lines";
import { useCapabilityText } from "./capability-name";

/** One capability the agent has: what it does, the rest on demand. */
export function CapabilityRow({
  program,
  entry,
  dependencies,
  inactive,
  busy,
  disabled,
  onRemove,
  onConnect,
}: {
  program: Program;
  entry: PluginCatalogEntryDto;
  dependencies: readonly PluginDependency[];
  /** #2423, ADR-0366: stored, not in effect on the instance default. */
  inactive: boolean;
  busy: boolean;
  disabled: boolean;
  onRemove: () => void;
  onConnect: (id: string) => void;
}) {
  const t = useTranslations("agents");
  const tCapabilities = useTranslations("agent_capabilities");
  const text = useCapabilityText()(program);
  const [open, setOpen] = useState(false);
  const needy = dependencies.filter(dependencyNeedsAction);

  return (
    <li className="flex flex-col gap-10 border-b border-b-line px-18 py-14 last:border-b-0">
      <div className="flex items-center justify-between gap-16">
        <div className="flex min-w-0 flex-col gap-2">
          <span className="text-14 font-medium text-ink">{text.name}</span>
          {text.description && (
            <span className="text-13 text-text">{text.description}</span>
          )}
          {inactive && (
            <Status tone="warn" size={12}>
              {t("plugin.inactive_on_default")}
            </Status>
          )}
          {needy.length > 0 && (
            <span className="text-13">
              <PluginDependencyLines
                dependencies={needy}
                disabled={disabled}
                onConnect={onConnect}
              />
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-18">
          <TextLink
            aria-label={tCapabilities("list.details_aria", {
              capability: text.name,
            })}
            onClick={() => setOpen((value) => !value)}
          >
            {t(open ? "plugin.details_hide" : "plugin.details")}
          </TextLink>
          <Button
            size={32}
            variant="ghost"
            aria-label={tCapabilities("list.remove_aria", {
              capability: text.name,
            })}
            loading={busy}
            disabled={disabled}
            onClick={onRemove}
          >
            {tCapabilities("button.remove")}
          </Button>
        </div>
      </div>
      {open && (
        <div className="flex flex-wrap items-center gap-x-14 gap-y-4 text-12 text-meta">
          <Mono size={12} color="meta">
            {entry.id}
          </Mono>
          <span>{entry.kind}</span>
          {!entry.multi_instance && (
            <span title={entry.multi_instance_justification}>
              {t("plugin.single_instance")}
            </span>
          )}
          {entry.privacy_class === "strict" && (
            <span>{t("overview.privacy_strict_badge")}</span>
          )}
          {entry.memory_reads.length > 0 && (
            <span title={t("overview.memory_read_tooltip")}>
              {t("plugin.memory_reads", {
                scopes: entry.memory_reads.join(", "),
              })}
            </span>
          )}
          {entry.memory_writes.length > 0 && (
            <span title={t("overview.memory_write_tooltip")}>
              {t("plugin.memory_writes", {
                scopes: entry.memory_writes.join(", "),
              })}
            </span>
          )}
          {entry.network_outbound.length > 0 && (
            <span>
              {t("overview.network_label")} {entry.network_outbound.join(", ")}
            </span>
          )}
          <PluginDependencyLines
            dependencies={dependencies}
            disabled={disabled}
            onConnect={onConnect}
          />
        </div>
      )}
    </li>
  );
}

/** A capability on offer, with the one button that applies to it. */
export function OfferRow({
  name,
  description,
  children,
}: {
  name: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className="flex items-center justify-between gap-16 border-b border-b-line px-16 py-12 last:border-b-0">
      <div className="flex min-w-0 flex-col gap-2">
        <span className="text-14 font-medium text-ink">{name}</span>
        {description && (
          <span className="line-clamp-2 text-13 text-text">{description}</span>
        )}
      </div>
      <div className="shrink-0">{children}</div>
    </li>
  );
}
