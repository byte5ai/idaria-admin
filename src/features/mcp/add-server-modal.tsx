"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Checkbox,
  Field,
  InlineNotice,
  Modal,
  Select,
  Stack,
  TextInput,
} from "@/components/ui";
import {
  createMcpServer,
  DEPRECATED_MCP_TRANSPORTS,
  listMcpServers,
  type McpServerNode,
  type McpTransport,
  saveMcpServerConfig,
} from "@/lib/core/agent-builder";
import { ApiError } from "@/lib/core/api";

import { EnvRowsEditor } from "./env-rows-editor";
import { McpError } from "./mcp-error";
import { type StdioIsolation, stdioPosture } from "./mcp-lib";
import {
  configErrorWhat,
  type EnvRow,
  envRowProblems,
  envRowsToSave,
  filledEnvRows,
} from "./server-config-lib";

/** Absolute http(s), or a `{placeholder}` the server config fills in later. */
function isAcceptableEndpoint(raw: string): boolean {
  if (raw.includes("{")) return true;
  try {
    const { protocol } = new URL(raw);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

export function AddServerModal({
  stdio,
  onClose,
  onCreated,
}: {
  /** From the server list; absent until it loaded. */
  stdio?: StdioIsolation;
  onClose: () => void;
  onCreated: (server: McpServerNode) => Promise<void>;
}) {
  const t = useTranslations("mcp");
  const tGlobal = useTranslations("global");
  const [name, setName] = useState("");
  const [transport, setTransport] = useState<McpTransport>("http");
  const [endpoint, setEndpoint] = useState("");
  const [showDeprecated, setShowDeprecated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [existing, setExisting] = useState<McpServerNode>();
  const [envRows, setEnvRows] = useState<EnvRow[]>([]);
  // #2414: created, but its environment variables were not stored.
  const [orphan, setOrphan] = useState<McpServerNode>();

  const trimmedEndpoint = endpoint.trim();
  const remote = transport !== "stdio";
  const endpointInvalid =
    remote && trimmedEndpoint !== "" && !isAcceptableEndpoint(trimmedEndpoint);
  const envProblems = remote ? {} : envRowProblems(envRows);
  const envInvalid = Object.keys(envProblems).length > 0;

  /** A stdio server gets its variables right after it exists. */
  const withEnv = async (server: McpServerNode) => {
    if (remote || filledEnvRows(envRows).length === 0) {
      await onCreated(server);
      return;
    }
    await saveMcpServerConfig(server.id, envRowsToSave(envRows))
      .then(() => onCreated(server))
      .catch((cause: unknown) => {
        setOrphan(server);
        setError(cause);
      });
  };

  // A created server must show up in the list even when its variables failed.
  const close = () => void (orphan ? onCreated(orphan) : onClose());

  const retryEnv = async (server: McpServerNode) => {
    setBusy(true);
    setError(undefined);
    await withEnv(server);
    setBusy(false);
  };

  const create = async () => {
    setBusy(true);
    setError(undefined);
    setExisting(undefined);
    setOrphan(undefined);
    await createMcpServer({
      name: name.trim(),
      transport,
      endpoint: trimmedEndpoint || null,
    })
      .then(withEnv)
      .catch(async (cause: unknown) => {
        // The modal only creates, so a taken name would be a dead end.
        const wanted = name.trim().toLowerCase();
        const match =
          cause instanceof ApiError && cause.status === 409
            ? await listMcpServers()
                .then(({ servers }) =>
                  servers.find(
                    (server) => server.name.trim().toLowerCase() === wanted,
                  ),
                )
                .catch(() => undefined)
            : undefined;
        if (match) setExisting(match);
        else setError(cause);
      });
    setBusy(false);
  };

  return (
    <Modal
      open
      onClose={busy ? undefined : close}
      width={520}
      title={t("add.title")}
      description={t("add.description")}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={close}>
            {tGlobal("button.cancel")}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={
              !name.trim() ||
              endpointInvalid ||
              envInvalid ||
              (remote && !trimmedEndpoint)
            }
            onClick={() => void (orphan ? retryEnv(orphan) : create())}
          >
            {orphan ? t("add.env_retry") : t("button.add_server")}
          </Button>
        </>
      }
    >
      <Stack>
        <Field label={t("field.name")} required>
          <TextInput
            value={name}
            disabled={Boolean(orphan)}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label={t("field.transport")}>
          <Select<McpTransport>
            value={transport}
            disabled={Boolean(orphan)}
            onChange={setTransport}
            options={[
              { value: "http", label: "http", mono: true },
              { value: "stdio", label: "stdio", mono: true },
              ...(showDeprecated
                ? DEPRECATED_MCP_TRANSPORTS.map((value) => ({
                    value,
                    label: value,
                    mono: true,
                    description: t("status.deprecated"),
                  }))
                : []),
            ]}
          />
        </Field>
        <Checkbox
          label={t("add.show_deprecated")}
          description={t("add.deprecated_hint")}
          checked={showDeprecated}
          onChange={(event) => {
            setShowDeprecated(event.target.checked);
            // A hidden value must not stay selected.
            if (
              !event.target.checked &&
              DEPRECATED_MCP_TRANSPORTS.includes(transport)
            ) {
              setTransport("http");
            }
          }}
        />
        {transport === "stdio" && <StdioNotice isolation={stdio} />}
        <Field
          label={t("field.endpoint")}
          required={remote}
          qualifier={remote ? undefined : t("field.optional")}
          error={endpointInvalid ? t("add.endpoint_invalid") : undefined}
        >
          <TextInput
            mono
            value={endpoint}
            disabled={Boolean(orphan)}
            onChange={(event) => setEndpoint(event.target.value)}
          />
        </Field>
        {transport === "stdio" && (
          <EnvRowsEditor
            rows={envRows}
            problems={envProblems}
            disabled={busy}
            onChange={setEnvRows}
          />
        )}
        {orphan && (
          <InlineNotice
            tone="warn"
            title={t("add.env_failed_title", { name: orphan.name })}
            actions={
              <Button size={32} onClick={() => void onCreated(orphan)}>
                {t("add.existing_action")}
              </Button>
            }
          >
            {t("add.env_failed_text")}
          </InlineNotice>
        )}
        {Boolean(error) && (
          <McpError error={error} {...configErrorWhat(error, t)} />
        )}
        {existing && (
          <InlineNotice
            tone="warn"
            title={t("add.existing_title", { name: existing.name })}
            actions={
              <Button size={32} onClick={() => void onCreated(existing)}>
                {t("add.existing_action")}
              </Button>
            }
          >
            {existing.endpoint ?? t("server.no_endpoint")}
            {filledEnvRows(envRows).length > 0 && (
              <>
                <br />
                {t("add.existing_env_dropped")}
              </>
            )}
          </InlineNotice>
        )}
      </Stack>
    </Modal>
  );
}

/** ADR 0270 — how a stdio child runs here; a broken switch is named before a
 *  Discover runs into it. */
function StdioNotice({ isolation }: { isolation?: StdioIsolation }) {
  const t = useTranslations("mcp");
  const posture = stdioPosture(isolation);
  return (
    <InlineNotice
      tone={posture === "broken" ? "warn" : "info"}
      title={t(`add.stdio_${posture}_title`)}
    >
      {t(`add.stdio_${posture}_text`, {
        reason: isolation?.stdioIsolationError ?? "",
      })}
    </InlineNotice>
  );
}
