"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  ConfirmAction,
  EmptyState,
  ErrorBlock,
  Field,
  Hint,
  Pane,
  SecretInput,
  Skeleton,
  Stack,
  Table,
  TableScroll,
  Td,
  TextInput,
  Th,
  Tr,
} from "@/components/ui";
import { McpError } from "@/features/mcp/mcp-error";
import {
  addMcpRegistry,
  deleteMcpRegistry,
  listMcpRegistries,
} from "@/lib/core/agent-builder";
import { useResource } from "@/lib/use-resource";

/** Catalogs the MCP marketplace searches. At least one stays configured. */
export function McpRegistriesPane() {
  const t = useTranslations("mcp");
  const tRegistries = useTranslations("system_registries");
  const resource = useResource(
    () => listMcpRegistries().then((result) => result.registries),
    [],
  );
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<unknown>(undefined);

  const add = async () => {
    setAdding(true);
    setAddError(undefined);
    await addMcpRegistry({
      name: name.trim(),
      url: url.trim(),
      ...(token.trim()
        ? { authKind: "bearer" as const, token: token.trim() }
        : {}),
    })
      .then(async (registry) => {
        setName("");
        setUrl("");
        setToken("");
        await resource.reload();
        return registry;
      })
      .catch((cause: unknown) => setAddError(cause));
    setAdding(false);
  };

  const registries = resource.data;

  return (
    <>
      <Hint>{tRegistries("page.mcp_hint")}</Hint>
      <Pane title={tRegistries("add.pane")}>
        <Stack>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1.4fr)_auto] items-end gap-12">
            <Field label={t("field.name")} required>
              <TextInput
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            <Field label={t("field.url")} required>
              <TextInput
                mono
                value={url}
                onChange={(event) => setUrl(event.target.value)}
              />
            </Field>
            <Field label={t("field.token")} qualifier={t("field.optional")}>
              <SecretInput
                value={token}
                onChange={(event) => setToken(event.target.value)}
              />
            </Field>
            <Button
              variant="primary"
              loading={adding}
              disabled={!name.trim() || !url.trim()}
              onClick={() => void add()}
            >
              {tRegistries("button.add")}
            </Button>
          </div>
          {Boolean(addError) && <McpError error={addError} />}
        </Stack>
      </Pane>

      {registries === undefined && resource.loading && (
        <Pane flush title={tRegistries("list.pane")}>
          <Stack gap={14} className="p-16" aria-busy="true">
            <Skeleton height={28} />
            <Skeleton height={28} />
          </Stack>
        </Pane>
      )}
      {registries === undefined && !resource.loading && (
        <ErrorBlock
          title={tRegistries("list.pane")}
          error={resource.error}
          onRetry={() => void resource.reload()}
        />
      )}
      {registries?.length === 0 && (
        <EmptyState
          title={tRegistries("list.pane")}
          message={t("empty.no_registries")}
        />
      )}
      {registries && registries.length > 0 && (
        <Pane
          flush
          title={tRegistries("list.pane")}
          description={tRegistries("list.hint")}
        >
          <TableScroll>
            <Table rowHeight={52}>
              <thead>
                <tr>
                  <Th>{t("field.name")}</Th>
                  <Th>{t("field.url")}</Th>
                  <Th>{t("field.token")}</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {registries.map((registry) => (
                  <Tr key={registry.id}>
                    <Td strong>{registry.name}</Td>
                    <Td>
                      <span className="font-mono text-13">{registry.url}</span>
                    </Td>
                    <Td>
                      {tRegistries(
                        registry.hasToken ? "token.set" : "field.token_none",
                      )}
                    </Td>
                    <Td className="text-right">
                      {registries.length > 1 && (
                        <ConfirmAction
                          level={1}
                          tone="warn"
                          title={t("confirm.remove_registry_title", {
                            name: registry.name,
                          })}
                          confirmLabel={t("button.remove_registry")}
                          onConfirm={() =>
                            deleteMcpRegistry(registry.id).then(() =>
                              resource.reload(),
                            )
                          }
                          trigger={({ start, busy }) => (
                            <Button
                              variant="danger"
                              size={32}
                              loading={busy}
                              onClick={start}
                            >
                              {t("button.remove_registry")}
                            </Button>
                          )}
                        >
                          <Hint>{t("confirm.remove_registry_text")}</Hint>
                        </ConfirmAction>
                      )}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </TableScroll>
        </Pane>
      )}
    </>
  );
}
