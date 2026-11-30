"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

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
  const [rows, setRows] = useState<HeaderRow[]>([]);
  const [nextId, setNextId] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<unknown>();

  useEffect(() => {
    if (!stored.data) return;
    const next = rowsFromHeaders(stored.data.headers);
    setRows(next);
    setNextId(next.length);
  }, [stored.data]);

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

  const update = (id: number, patch: Partial<HeaderRow>) =>
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );

  const save = async () => {
    setBusy(true);
    setSaved(false);
    setError(undefined);
    await saveMcpServerHeaders(server.id, headersToSave(rows))
      .then(async () => {
        setSaved(true);
        await stored.reload();
        await onSaved();
        return true;
      })
      .catch((cause: unknown) => setError(cause));
    setBusy(false);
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
                setRows((current) => current.filter((r) => r.id !== row.id))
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
              setRows((current) => [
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
          {saved && <Status tone="ok">{t("headers.saved")}</Status>}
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
