"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRef, useState } from "react";

import {
  Code,
  Divider,
  Fact,
  FactGrid,
  Hint,
  InlineNotice,
  Pane,
  Row,
  Stack,
  TextLink,
  WizardSteps,
} from "@/components/ui";
import {
  getMcpAuthStatus,
  type McpGrantMatrixRow,
  type McpServerNode,
} from "@/lib/core/agent-builder";
import { useResource } from "@/lib/use-resource";

import { type DiscoverNotice, flowSteps, safeHttpUrl } from "./mcp-lib";
import { ServerAuth, ServerDelegation } from "./server-auth";
import { ServerConfig } from "./server-config";
import { refusedEnvKeys } from "./server-config-lib";
import { ServerHeaders } from "./server-headers";
import { ServerTools } from "./server-tools";

function Provenance({ server }: { server: McpServerNode }) {
  const t = useTranslations("mcp");
  const source = safeHttpUrl(server.sourceUrl);
  if (server.source !== "marketplace") return <>{t("server.source_manual")}</>;
  const parts = [
    t("server.source_marketplace"),
    server.license ?? t("server.unlicensed"),
    ...(server.author ? [server.author] : []),
  ];
  return (
    <>
      {parts.join(" · ")}
      {source && (
        <>
          {" "}
          <TextLink href={source} external icon="external">
            {t("server.source_link")}
          </TextLink>
        </>
      )}
    </>
  );
}

export function ServerDetail({
  server,
  grants,
  notice,
  discovering,
  onDiscover,
  onChanged,
  onClearNotice,
  onAssign,
}: {
  server: McpServerNode;
  grants: readonly McpGrantMatrixRow[] | undefined;
  notice: DiscoverNotice | null;
  discovering: boolean;
  onDiscover: () => void;
  onChanged: () => Promise<void>;
  onClearNotice: () => void;
  onAssign: () => void;
}) {
  const t = useTranslations("mcp");
  const format = useFormatter();
  // Headers can add config placeholders, so a save remounts the config pane.
  const [configKey, setConfigKey] = useState(0);
  const auth = useResource(() => getMcpAuthStatus(server.id), [server.id]);
  const status = auth.data;
  const unauthorized = Boolean(status?.protected && !status.connected);
  const delegation = status?.delegation ?? server.delegation;
  const tools = server.discoveredTools.length;
  const refused = refusedEnvKeys(server);
  const configRef = useRef<HTMLDivElement>(null);

  const noticeHost =
    notice?.kind === "auth" ? notice.host || status?.issuerHost : undefined;

  return (
    <>
      <Pane pad={16}>
        <WizardSteps
          steps={flowSteps(
            server,
            grants,
            Boolean(status?.protected),
            Boolean(status?.connected),
            {
              add: t("flow.add"),
              connect: t("flow.connect"),
              discover: t("flow.discover"),
              acknowledge: t("flow.acknowledge"),
              release: t("flow.release"),
            },
          )}
        />
      </Pane>
      <Pane
        title={server.name}
        tone={
          refused.length > 0
            ? "down"
            : unauthorized || notice
              ? "warn"
              : undefined
        }
        description={
          notice?.kind !== "auth"
            ? undefined
            : noticeHost
              ? t("server.discover_needs_auth", { host: noticeHost })
              : t("server.discover_needs_auth_unknown")
        }
      >
        <Stack>
          <FactGrid columns={3}>
            <Fact label={t("server.endpoint")}>
              {server.endpoint ? (
                <Code>{server.endpoint}</Code>
              ) : (
                t("server.no_endpoint")
              )}
            </Fact>
            <Fact label={t("server.last_discovered")}>
              {server.lastDiscoveredAt
                ? format.dateTime(new Date(server.lastDiscoveredAt), {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })
                : t("server.never")}
            </Fact>
            <Fact label={t("server.source")}>
              <Provenance server={server} />
            </Fact>
          </FactGrid>

          {refused.length > 0 && (
            <InlineNotice
              tone="down"
              title={t("server.env_refused_title")}
              actions={
                <TextLink
                  icon="arrow-right"
                  onClick={() =>
                    configRef.current?.scrollIntoView({ block: "start" })
                  }
                >
                  {t("server.env_refused_action")}
                </TextLink>
              }
            >
              {t("server.env_refused_text", {
                count: refused.length,
                keys: refused.join(", "),
              })}
            </InlineNotice>
          )}
          {notice?.kind === "placeholder" && (
            <InlineNotice tone="down" title={t("server.placeholder_title")}>
              {t("server.placeholder_text", {
                placeholders: notice.placeholders.join(", "),
              })}
            </InlineNotice>
          )}
          {notice?.kind === "config" && (
            <InlineNotice tone="warn" title={t("server.config_required_title")}>
              {t("server.config_required_text", {
                fields: notice.missing.join(", "),
              })}
            </InlineNotice>
          )}
          {server.privacyBypass && (
            <InlineNotice tone="warn" title={t("server.unmasked_title")}>
              {t("server.unmasked_text")}
            </InlineNotice>
          )}
          {server.kgIngest && (
            <Hint>
              {server.privacyBypass
                ? t("server.kg_raw")
                : t("server.kg_digest")}
            </Hint>
          )}

          <Divider />
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-28 max-md:grid-cols-1">
            <ServerAuth
              server={server}
              auth={auth}
              onConnected={() => {
                onClearNotice();
                void onChanged();
              }}
            />
            {delegation && (
              <ServerDelegation
                server={server}
                delegation={delegation}
                identityResolved={status?.identityResolved}
                onChanged={async () => {
                  await Promise.all([auth.reload(), onChanged()]);
                }}
              />
            )}
          </div>

          {server.status === "enabled" && tools > 0 && (
            <>
              <Divider />
              <Row gap={12}>
                <Hint>{t("server.assign_prompt", { count: tools })}</Hint>
                <TextLink onClick={onAssign} icon="arrow-right">
                  {t("button.assign_tools")}
                </TextLink>
              </Row>
            </>
          )}
        </Stack>
      </Pane>

      <ServerHeaders
        server={server}
        onSaved={async () => {
          setConfigKey((key) => key + 1);
          await onChanged();
        }}
      />

      <div ref={configRef} className="scroll-mt-24">
        <ServerConfig
          key={configKey}
          serverId={server.id}
          transport={server.transport}
          endpoint={server.endpoint}
          missing={notice?.kind === "config" ? notice.missing : []}
          onSaved={async () => {
            onClearNotice();
            await onChanged();
          }}
        />
      </div>

      <ServerTools
        server={server}
        discovering={discovering}
        onDiscover={onDiscover}
        onChanged={onChanged}
      />
    </>
  );
}
