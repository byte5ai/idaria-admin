"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Checkbox,
  DegradedSection,
  Hint,
  IconButton,
  Pane,
  Row,
  SecretInput,
  Stack,
  Status,
  TextInput,
} from "@/components/ui";
import {
  getMcpServerHeaders,
  type McpServerNode,
  saveMcpServerHeaders,
} from "@/lib/core/agent-builder";
import { ApiError } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { McpError } from "./mcp-error";
import {
  type HeaderRow,
  headersToSave,
  isHeaderErrorCode,
  rowsFromHeaders,
} from "./server-headers-lib";

/**
 * #1912 / ADR-0210: static request headers of an http or sse server (an API
 * key in `x-api-key`, `Authorization: Bearer …`). A secret header goes to the
 * vault and is never shown again; its row keeps only the name.
 */
export function ServerHeaders({
  server,
  onSaved,
}: {
  server: McpServerNode;
  /** After a save, so the config fields (derived from headers) reload. */
  onSaved: () => Promise<void>;
}) {
  const t = useTranslations("mcp");
  const stored = useResource(() => getMcpServerHeaders(server.id), [server.id]);
  // The form restarts from the server's rows after each save.
  const [revision, setRevision] = useState(0);
  const [saved, setSaved] = useState(false);

  if (server.transport === "stdio") return null;
  if (stored.error && !stored.data) {
    return (
      <DegradedSection
        title={t("headers.title")}
        reason={t("headers.load_failed")}
        onRetry={() => void stored.reload()}
      />
    );
  }
  if (!stored.data) return null;

  return (
    <HeadersForm
      key={`${server.id}:${revision}`}
      serverId={server.id}
      initial={rowsFromHeaders(stored.data.headers)}
      saved={saved}
      onSaved={async () => {
        await stored.reload();
        setSaved(true);
        setRevision((current) => current + 1);
        await onSaved();
      }}
    />
  );
}

function HeadersForm({
  serverId,
  initial,
  saved,
  onSaved,
}: {
  serverId: string;
  initial: HeaderRow[];
  saved: boolean;
  onSaved: () => Promise<void>;
}) {
  const t = useTranslations("mcp");
  const [rows, setRows] = useState<HeaderRow[]>(initial);
  const [nextId, setNextId] = useState(initial.length);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<unknown>();

  const change = (next: (current: HeaderRow[]) => HeaderRow[]) => {
    setRows(next);
    setDirty(true);
  };
  const update = (id: number, patch: Partial<HeaderRow>) =>
    change((current) =>
      current.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );

  const save = async () => {
    setBusy(true);
    setError(undefined);
    await saveMcpServerHeaders(serverId, headersToSave(rows))
      .then(onSaved)
      .catch((cause: unknown) => {
        setError(cause);
        setBusy(false);
      });
  };

  const code = error instanceof ApiError ? error.code : null;

  return (
    <Pane title={t("headers.title")} description={t("headers.description")}>
      <Stack>
        {rows.map((row) => (
          <Row key={row.id} gap={10} align="end">
            <TextInput
              mono
              aria-label={t("headers.name")}
              placeholder={t("headers.name_placeholder")}
              className="w-220"
              value={row.name}
              disabled={busy}
              onChange={(event) => update(row.id, { name: event.target.value })}
            />
            {row.secret ? (
              <SecretInput
                aria-label={t("headers.value")}
                placeholder={t("headers.secret_placeholder")}
                stored={row.stored}
                storedLabel={t("headers.secret_stored")}
                value={row.value}
                disabled={busy}
                onChange={(event) =>
                  update(row.id, { value: event.target.value })
                }
              />
            ) : (
              <TextInput
                aria-label={t("headers.value")}
                placeholder={t("headers.value_placeholder")}
                value={row.value}
                disabled={busy}
                onChange={(event) =>
                  update(row.id, { value: event.target.value })
                }
              />
            )}
            <Checkbox
              label={t("headers.secret")}
              checked={row.secret}
              // A stored secret never comes back to the browser: turning it
              // plain would need a new value, so the box stays locked.
              disabled={busy || row.stored}
              onChange={(event) =>
                update(row.id, { secret: event.target.checked })
              }
            />
            <IconButton
              icon="x"
              label={t("headers.remove")}
              size={32}
              disabled={busy}
              onClick={() =>
                change((current) => current.filter((r) => r.id !== row.id))
              }
            />
          </Row>
        ))}
        {rows.length === 0 && <Hint>{t("headers.empty")}</Hint>}
        <Row gap={12}>
          <Button
            size={32}
            disabled={busy}
            onClick={() => {
              change((current) => [
                ...current,
                {
                  id: nextId,
                  name: "",
                  secret: true,
                  value: "",
                  stored: false,
                },
              ]);
              setNextId(nextId + 1);
            }}
          >
            {t("headers.add")}
          </Button>
          <Button
            variant="primary"
            size={32}
            loading={busy}
            onClick={() => void save()}
          >
            {t("headers.save")}
          </Button>
          {saved && !dirty && <Status tone="ok">{t("headers.saved")}</Status>}
        </Row>
        {Boolean(error) && (
          <McpError
            error={error}
            {...(isHeaderErrorCode(code)
              ? { what: t(`headers.error.${code}`) }
              : {})}
          />
        )}
      </Stack>
    </Pane>
  );
}
