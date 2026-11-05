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
} from "@/lib/core/agent-builder";
import { ApiError } from "@/lib/core/api";

import { McpError } from "./mcp-error";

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
  onClose,
  onCreated,
}: {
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

  const trimmedEndpoint = endpoint.trim();
  const remote = transport !== "stdio";
  const endpointInvalid =
    remote && trimmedEndpoint !== "" && !isAcceptableEndpoint(trimmedEndpoint);

  const create = async () => {
    setBusy(true);
    setError(undefined);
    setExisting(undefined);
    await createMcpServer({
      name: name.trim(),
      transport,
      endpoint: trimmedEndpoint || null,
    })
      .then(onCreated)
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
      onClose={busy ? undefined : onClose}
      width={520}
      title={t("add.title")}
      description={t("add.description")}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {tGlobal("button.cancel")}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={
              !name.trim() || endpointInvalid || (remote && !trimmedEndpoint)
            }
            onClick={() => void create()}
          >
            {t("button.add_server")}
          </Button>
        </>
      }
    >
      <Stack>
        <Field label={t("field.name")} required>
          <TextInput
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label={t("field.transport")}>
          <Select<McpTransport>
            value={transport}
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
        {transport === "stdio" && (
          <InlineNotice tone="info" title={t("add.stdio_title")}>
            {t("add.stdio_text")}
          </InlineNotice>
        )}
        <Field
          label={t("field.endpoint")}
          required={remote}
          qualifier={remote ? undefined : t("field.optional")}
          error={endpointInvalid ? t("add.endpoint_invalid") : undefined}
        >
          <TextInput
            mono
            value={endpoint}
            onChange={(event) => setEndpoint(event.target.value)}
          />
        </Field>
        {Boolean(error) && <McpError error={error} />}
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
          </InlineNotice>
        )}
      </Stack>
    </Modal>
  );
}
