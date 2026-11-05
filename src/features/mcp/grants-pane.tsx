"use client";

import { useTranslations } from "next-intl";
import { Fragment, useState } from "react";

import {
  Button,
  Code,
  ConfirmAction,
  DegradedSection,
  EmptyState,
  Field,
  Hint,
  Icon,
  Pane,
  ResultReceipt,
  Row,
  ScanVerdict,
  Select,
  Stack,
  Status,
  Table,
  TableScroll,
  TableSkeletonRows,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import {
  grantMcpToolToOrchestrator,
  listMcpOrchestrators,
  type McpGrantMatrixRow,
  type McpServerNode,
  revokeMcpGrant,
} from "@/lib/core/agent-builder";
import { type Resource, useResource } from "@/lib/use-resource";

import { McpError } from "./mcp-error";
import { toolState } from "./mcp-lib";

type GrantGroup = {
  key: string;
  kind: McpGrantMatrixRow["holderKind"];
  holder: string;
  sub: string | null;
  server: string;
  tools: McpGrantMatrixRow[];
};

function groupGrants(rows: readonly McpGrantMatrixRow[]): GrantGroup[] {
  const groups = new Map<string, GrantGroup>();
  for (const row of rows) {
    const sub =
      row.holderKind === "subagent" || row.holderKind === "skill"
        ? row.subAgentName
        : null;
    const key = [
      row.holderKind,
      row.agentSlug ?? row.agentName ?? "",
      row.subAgentId ?? sub ?? "",
      row.serverId ?? row.serverName ?? "",
    ].join("|");
    const group = groups.get(key) ?? {
      key,
      kind: row.holderKind,
      holder: row.agentName ?? row.agentSlug ?? "?",
      sub,
      server: row.serverName ?? row.serverId ?? "?",
      tools: [],
    };
    group.tools.push(row);
    groups.set(key, group);
  }
  return [...groups.values()];
}

type GrantReceipt = {
  applied: number;
  skipped: { count: number; code: string }[];
  failed: number;
};

function ReleaseForm({
  servers,
  grants,
  initialServer,
}: {
  servers: McpServerNode[];
  grants: Resource<McpGrantMatrixRow[]>;
  initialServer: string | undefined;
}) {
  const t = useTranslations("mcp");
  const orchestrators = useResource(
    () => listMcpOrchestrators().then((r) => r.orchestrators),
    [],
  );
  const [pickedAgent, setPickedAgent] = useState("");
  const [serverId, setServerId] = useState(initialServer ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>();
  const [receipt, setReceipt] = useState<GrantReceipt>();

  const agent = pickedAgent || orchestrators.data?.[0]?.slug || "";
  const server = servers.find((entry) => entry.id === serverId);
  const granted = new Set(
    (grants.data ?? [])
      .filter(
        (row) =>
          row.holderKind === "agent" &&
          row.agentSlug === agent &&
          row.serverId === serverId,
      )
      .map((row) => row.toolName),
  );
  const tools = (server?.discoveredTools ?? []).map((tool) => ({
    tool,
    state: toolState(tool),
  }));
  const open = tools.filter((entry) => !granted.has(entry.tool.name));

  const grantOne = async (toolName: string) => {
    setBusy(toolName);
    setError(undefined);
    setReceipt(undefined);
    await grantMcpToolToOrchestrator(agent, serverId, toolName)
      .then(grants.reload)
      .catch((cause: unknown) => setError(cause));
    setBusy(null);
  };

  const grantAll = async () => {
    setBusy("all");
    setError(undefined);
    setReceipt(undefined);
    const allowed = open.filter((entry) => !entry.state.blocked);
    const skipped = new Map<string, number>();
    for (const entry of open.filter((item) => item.state.blocked)) {
      const code = entry.state.verdict;
      skipped.set(code, (skipped.get(code) ?? 0) + 1);
    }
    const results = await Promise.allSettled(
      allowed.map((entry) =>
        grantMcpToolToOrchestrator(agent, serverId, entry.tool.name),
      ),
    );
    const failures = results.filter((result) => result.status === "rejected");
    setReceipt({
      applied: results.length - failures.length,
      skipped: [...skipped].map(([code, count]) => ({ code, count })),
      failed: failures.length,
    });
    setError(failures[0]?.reason);
    await grants.reload();
    setBusy(null);
  };

  return (
    <Pane title={t("grant.title")} description={t("grant.description")}>
      <Stack>
        {Boolean(orchestrators.error) && !orchestrators.data && (
          <DegradedSection
            title={t("grant.orchestrator")}
            reason={t("error.orchestrators_failed")}
            onRetry={() => void orchestrators.reload()}
          />
        )}
        <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-12 max-md:grid-cols-1">
          <Field label={t("grant.orchestrator")}>
            <Select
              value={agent}
              disabled={!orchestrators.data?.length}
              onChange={setPickedAgent}
              options={(orchestrators.data ?? []).map((entry) => ({
                value: entry.slug,
                label: entry.name,
              }))}
            />
          </Field>
          <Field label={t("field.server")}>
            <Select
              value={serverId}
              placeholder={t("grant.pick_server")}
              onChange={(value) => {
                setServerId(value);
                setReceipt(undefined);
              }}
              options={servers.map((entry) => ({
                value: entry.id,
                label: entry.name,
              }))}
            />
          </Field>
        </div>
        {!server && <Hint>{t("grant.pick_hint")}</Hint>}
        {server && tools.length === 0 && <Hint>{t("grant.no_tools")}</Hint>}
        {tools.length > 0 && (
          <>
            <TableScroll>
              <Table>
                <thead>
                  <tr>
                    <Th>{t("column.tool")}</Th>
                    <Th>{t("column.verdict")}</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {tools.map(({ tool, state }) => (
                    <tr key={tool.name}>
                      <Td strong>
                        <Code>{tool.name}</Code>
                      </Td>
                      <Td>
                        <ScanVerdict
                          verdict={state.verdict}
                          acknowledged={state.acknowledged}
                          stale={state.stale}
                        />
                      </Td>
                      <Td align="right">
                        {granted.has(tool.name) && (
                          <Status tone="ok">{t("grant.granted")}</Status>
                        )}
                        {!granted.has(tool.name) && state.blocked && (
                          <Hint>
                            {state.needsAck
                              ? t("grant.blocked_ack")
                              : t("grant.blocked_scan")}
                          </Hint>
                        )}
                        {!granted.has(tool.name) && !state.blocked && (
                          <Button
                            size={32}
                            loading={busy === tool.name}
                            disabled={!agent || busy === "all"}
                            onClick={() => void grantOne(tool.name)}
                          >
                            {t("button.grant")}
                          </Button>
                        )}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </TableScroll>
            <Row>
              <Button
                variant="primary"
                size={32}
                loading={busy === "all"}
                disabled={!agent || open.length === 0}
                onClick={() => void grantAll()}
              >
                {t("button.grant_all")}
              </Button>
              <Hint>{t("grant.gate_hint")}</Hint>
            </Row>
          </>
        )}
        {receipt && (
          <ResultReceipt
            applied={t("grant.receipt_applied", { count: receipt.applied })}
            skipped={
              receipt.skipped.length > 0
                ? t("grant.receipt_skipped", {
                    count: receipt.skipped.reduce(
                      (sum, entry) => sum + entry.count,
                      0,
                    ),
                  })
                : undefined
            }
            failed={
              receipt.failed > 0
                ? t("grant.receipt_failed", { count: receipt.failed })
                : undefined
            }
            reasons={receipt.skipped}
          />
        )}
        {Boolean(error) && <McpError error={error} />}
      </Stack>
    </Pane>
  );
}

function GrantToolRow({
  row,
  onChanged,
}: {
  row: McpGrantMatrixRow;
  onChanged: () => Promise<void>;
}) {
  const t = useTranslations("mcp");
  const revocable = row.holderKind === "agent" || row.holderKind === "subagent";
  return (
    <tr>
      <Td className="pl-40">
        <Code color="text">{row.toolName}</Code>
      </Td>
      <Td colSpan={2}>
        {row.blocked ? (
          <Status tone="down">{t("grant.state_blocked")}</Status>
        ) : row.notYetScanned ? (
          <Status tone="warn">{t("grant.state_unscanned")}</Status>
        ) : (
          <Status tone="ok">{t("grant.state_active")}</Status>
        )}
      </Td>
      <Td align="right">
        {revocable ? (
          <ConfirmAction
            level={1}
            tone="warn"
            title={t("confirm.revoke_grant_title", { tool: row.toolName })}
            confirmLabel={t("button.revoke")}
            onConfirm={() => revokeMcpGrant(row.grantId).then(onChanged)}
            trigger={({ start, busy }) => (
              <Button variant="ghost" size={32} loading={busy} onClick={start}>
                {t("button.revoke")}
              </Button>
            )}
          >
            <Hint>
              {t("confirm.revoke_grant_text", {
                holder: row.subAgentName ?? row.agentName ?? "?",
              })}
            </Hint>
          </ConfirmAction>
        ) : (
          <Hint>{t(`grant.manage_${row.holderKind}`)}</Hint>
        )}
      </Td>
    </tr>
  );
}

function GrantMatrix({ grants }: { grants: Resource<McpGrantMatrixRow[]> }) {
  const t = useTranslations("mcp");
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());

  if (grants.error && !grants.data) {
    return (
      <DegradedSection
        title={t("grant.matrix_title")}
        reason={t("error.grants_failed")}
        onRetry={() => void grants.reload()}
      />
    );
  }
  if (grants.data?.length === 0) {
    return <EmptyState message={t("empty.no_grants")} />;
  }

  const toggle = (key: string) => {
    const next = new Set(open);
    if (!next.delete(key)) next.add(key);
    setOpen(next);
  };

  return (
    <Pane flush title={t("grant.matrix_title")}>
      <TableScroll>
        <Table>
          <thead>
            <tr>
              <Th>{t("column.holder")}</Th>
              <Th>{t("column.server")}</Th>
              <Th>{t("column.tools")}</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {!grants.data && <TableSkeletonRows rows={3} columns={4} />}
            {groupGrants(grants.data ?? []).map((group) => {
              const expanded = open.has(group.key);
              return (
                <Fragment key={group.key}>
                  <Tr onClick={() => toggle(group.key)}>
                    <Td strong>
                      <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={(event) => {
                          event.stopPropagation();
                          toggle(group.key);
                        }}
                        className="inline-flex cursor-pointer items-center gap-8 border-0 bg-transparent p-0 text-left font-medium text-ink"
                      >
                        <Icon
                          name={expanded ? "chevron-down" : "chevron-right"}
                          size={14}
                          className="text-meta"
                        />
                        {group.holder}
                        {group.sub && ` · ${group.sub}`}
                      </button>
                      <Hint className="ml-8 font-normal">
                        {t(`grant.kind_${group.kind}`)}
                      </Hint>
                    </Td>
                    <Td>{group.server}</Td>
                    <Td>{group.tools.length}</Td>
                    <Td />
                  </Tr>
                  {expanded &&
                    group.tools.map((row) => (
                      <GrantToolRow
                        key={row.grantId}
                        row={row}
                        onChanged={grants.reload}
                      />
                    ))}
                </Fragment>
              );
            })}
          </tbody>
        </Table>
      </TableScroll>
    </Pane>
  );
}

export function GrantsPane({
  initialServer,
  servers,
  grants,
}: {
  initialServer: string | undefined;
  servers: Resource<McpServerNode[]>;
  grants: Resource<McpGrantMatrixRow[]>;
}) {
  const t = useTranslations("mcp");
  const enabled = (servers.data ?? []).filter(
    (server) => server.status === "enabled",
  );
  return (
    <Stack gap={24}>
      {servers.error && !servers.data ? (
        <DegradedSection
          title={t("grant.title")}
          reason={t("error.servers_failed")}
          onRetry={() => void servers.reload()}
        />
      ) : (
        <ReleaseForm
          servers={enabled}
          grants={grants}
          initialServer={initialServer}
        />
      )}
      <GrantMatrix grants={grants} />
    </Stack>
  );
}
