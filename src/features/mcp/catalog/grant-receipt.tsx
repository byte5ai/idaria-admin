"use client";

import { useTranslations } from "next-intl";

import { Hint, Stack, Status } from "@/components/ui";

import { McpError } from "../mcp-error";
import { type ServerHolders, serverHoldersOf } from "./catalog-api";
import {
  type GrantWrite,
  reservationFailed,
  toolsWriteFailed,
} from "./grant-step";

/** Who still holds the server, in plain words (409 on plugin_only). */
function HoldersDetail({ holders }: { holders: ServerHolders }) {
  const t = useTranslations("mcp");
  const lines = [
    holders.agents.length > 0 &&
      t("catalog.holders_agents", { names: holders.agents.join(", ") }),
    holders.workflows.length > 0 &&
      t("catalog.holders_workflows", {
        names: holders.workflows.map((flow) => flow.name).join(", "),
      }),
    holders.helperGrants > 0 &&
      t("catalog.holders_helpers", { count: holders.helperGrants }),
    holders.skillBindings > 0 &&
      t("catalog.holders_skills", { count: holders.skillBindings }),
    holders.serverWidePluginGrants.length > 0 &&
      t("catalog.holders_plugins", {
        names: holders.serverWidePluginGrants.join(", "),
      }),
  ].filter((line): line is string => typeof line === "string");
  return (
    <Stack gap={2}>
      {lines.map((line) => (
        <Hint key={line}>{line}</Hint>
      ))}
    </Stack>
  );
}

function WriteLine({ write }: { write: GrantWrite }) {
  const t = useTranslations("mcp");
  if (!write.ok) {
    const holders = serverHoldersOf(write.error);
    return (
      <Stack gap={6}>
        <Status tone="down">{t(`catalog.write_failed.${write.kind}`)}</Status>
        {holders && <HoldersDetail holders={holders} />}
        <McpError error={write.error} />
      </Stack>
    );
  }
  if (write.kind === "plugin_only") {
    return <Status tone="ok">{t("catalog.write_saved.plugin_only")}</Status>;
  }
  if (write.kind === "tools") {
    const tone =
      write.after === "running"
        ? "ok"
        : write.after === "errored"
          ? "down"
          : "warn";
    return (
      <Stack gap={4}>
        <Status tone={tone}>
          {t(`catalog.write_saved.tools_${write.after}`, {
            count: write.tools.length,
          })}
        </Status>
        {write.after === "errored" && write.activationError && (
          <Hint>{write.activationError}</Hint>
        )}
      </Stack>
    );
  }
  return (
    <Stack gap={4}>
      {write.keys.length > 0 && (
        <Status tone="ok">
          {t("catalog.write_saved.setting", { keys: write.keys.join(", ") })}
        </Status>
      )}
      {write.kept.length > 0 && (
        <Status tone="neutral">
          {t("catalog.write_saved.setting_kept", {
            keys: write.kept.join(", "),
          })}
        </Status>
      )}
    </Stack>
  );
}

/**
 * ADR 0418 — the grant step writes up to three things (tool list,
 * reservation, plugin setting); each one says whether it was saved. Only a
 * failed tool write stops the rest.
 */
export function GrantReceipt({ writes }: { writes: readonly GrantWrite[] }) {
  const t = useTranslations("mcp");
  if (writes.length === 0) return null;
  return (
    <Stack gap={8}>
      {writes.map((write) => (
        <WriteLine key={write.kind} write={write} />
      ))}
      {reservationFailed(writes) && (
        <Hint>{t("catalog.reservation_failed_hint")}</Hint>
      )}
      {toolsWriteFailed(writes) && <Hint>{t("catalog.write_stopped")}</Hint>}
    </Stack>
  );
}
