"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  ConfirmAction,
  EmptyState,
  ErrorBlock,
  Field,
  Hint,
  Menu,
  Page,
  PageHeader,
  Pane,
  Row,
  SecretInput,
  Skeleton,
  Stack,
  Status,
  Table,
  TableScroll,
  Tabs,
  Td,
  TextInput,
  Th,
} from "@/components/ui";
import {
  addRegistry,
  ApiError,
  deleteRegistry,
  listRegistries,
  type StoredRegistry,
  updateRegistry,
} from "@/lib/core/api";
import { registryErrorKey } from "@/lib/core/registry-errors";
import { useResource } from "@/lib/use-resource";

import { McpRegistriesPane } from "./mcp-registries-pane";

const REGISTRIES_PATH = "/system/registries";

function actionErrorKey(error: unknown): string | undefined {
  if (!(error instanceof ApiError)) return undefined;
  if (error.body.includes("registry_config.duplicate"))
    return "error.duplicate";
  if (error.body.includes("invalid_url")) return "error.invalid_url";
  if (error.body.includes("invalid_name")) return "error.invalid_name";
  if (error.body.includes("missing_fields")) return "error.missing_fields";
  if (error.body.includes("not_found")) return "error.not_found";
  return undefined;
}

function ActionError({ error }: { error: unknown }) {
  const t = useTranslations("system_registries");
  if (!error) return null;
  const key = actionErrorKey(error);
  const status = error instanceof ApiError ? error.status : 0;
  return (
    <ErrorBlock
      error={error}
      what={key ? t(key) : t("error.generic", { status })}
    />
  );
}

function RegistryState({ registry }: { registry: StoredRegistry }) {
  const t = useTranslations("system_registries");
  const { status } = registry;
  if (!status) {
    return <Status tone="rest">{t("state.unchecked")}</Status>;
  }
  if (status.ok) {
    return (
      <Status tone="ok">
        {t("state.reachable", { count: status.plugin_count ?? 0 })}
      </Status>
    );
  }
  return (
    <Stack gap={2}>
      <Status tone="down">{t("state.unreachable")}</Status>
      <Hint>{t(`reason.${registryErrorKey(status.error?.code)}`)}</Hint>
      {status.error && (
        <details>
          <summary className="cursor-pointer text-12 text-meta">
            {t("state.detail")}
          </summary>
          <Code size={12} color="meta">
            {status.error.message}
          </Code>
        </details>
      )}
    </Stack>
  );
}

function EditRow({
  registry,
  onDone,
  onReload,
}: {
  registry: StoredRegistry;
  onDone: () => void;
  onReload: () => Promise<void>;
}) {
  const t = useTranslations("system_registries");
  const [url, setUrl] = useState(registry.url);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(undefined);

  const run = async (patch: { url?: string; token?: string | null }) => {
    setBusy(true);
    setError(undefined);
    await (
      Object.keys(patch).length > 0
        ? updateRegistry(registry.name, patch)
        : Promise.resolve()
    )
      .then(async () => {
        onDone();
        await onReload();
        return undefined;
      })
      .catch((cause: unknown) => setError(cause));
    setBusy(false);
  };

  const save = () => {
    const patch: { url?: string; token?: string } = {};
    if (url.trim() && url.trim() !== registry.url) patch.url = url.trim();
    if (token.trim()) patch.token = token.trim();
    void run(patch);
  };

  return (
    <tr>
      <Td colSpan={5}>
        <Stack gap={10}>
          <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)] gap-12">
            <Field label={t("field.url")}>
              <TextInput
                mono
                value={url}
                onChange={(event) => setUrl(event.target.value)}
              />
            </Field>
            <Field label={t("field.replace_token")}>
              <SecretInput
                value={token}
                placeholder={
                  registry.has_token
                    ? t("field.token_unchanged")
                    : t("field.token_none")
                }
                onChange={(event) => setToken(event.target.value)}
              />
            </Field>
          </div>
          <Row gap={8}>
            <Button variant="primary" size={32} loading={busy} onClick={save}>
              {t("button.save")}
            </Button>
            <Button variant="ghost" size={32} disabled={busy} onClick={onDone}>
              {t("button.cancel")}
            </Button>
          </Row>
          <ActionError error={error} />
        </Stack>
      </Td>
    </tr>
  );
}

function RegistryRow({
  registry,
  editing,
  onEdit,
  onReload,
  onError,
}: {
  registry: StoredRegistry;
  editing: boolean;
  onEdit: (name: string | null) => void;
  onReload: () => Promise<void>;
  onError: (error: unknown) => void;
}) {
  const t = useTranslations("system_registries");

  const clearToken = async () => {
    onError(undefined);
    await updateRegistry(registry.name, { token: null })
      .then(() => onReload())
      .catch((cause: unknown) => onError(cause));
  };

  const remove = async () => {
    onError(undefined);
    await deleteRegistry(registry.name).then(() => onReload());
  };

  return (
    <>
      <tr>
        <Td strong>{registry.name}</Td>
        <Td>
          <Code color="text">{registry.url}</Code>
        </Td>
        <Td>{registry.has_token ? t("token.set") : t("token.public")}</Td>
        <Td>
          <RegistryState registry={registry} />
        </Td>
        <Td align="right">
          <ConfirmAction
            level={1}
            tone="warn"
            title={t("remove.title", { name: registry.name })}
            confirmLabel={t("button.remove")}
            onConfirm={remove}
            trigger={({ start }) => (
              <Menu
                label={t("button.actions", { name: registry.name })}
                items={[
                  {
                    label: t("button.edit"),
                    onSelect: () => onEdit(editing ? null : registry.name),
                  },
                  ...(registry.has_token
                    ? [
                        {
                          label: t("button.remove_token"),
                          onSelect: () => void clearToken(),
                        },
                      ]
                    : []),
                  {
                    label: t("button.remove"),
                    danger: true,
                    onSelect: start,
                  },
                ]}
              />
            )}
          >
            {t("remove.body")}
          </ConfirmAction>
        </Td>
      </tr>
      {editing && (
        <EditRow
          registry={registry}
          onDone={() => onEdit(null)}
          onReload={onReload}
        />
      )}
    </>
  );
}

function PluginRegistries() {
  const t = useTranslations("system_registries");
  const resource = useResource(() => listRegistries());
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<unknown>(undefined);
  const [rowError, setRowError] = useState<unknown>(undefined);
  const [editing, setEditing] = useState<string | null>(null);

  const add = async () => {
    setAdding(true);
    setAddError(undefined);
    await addRegistry({
      name: name.trim(),
      url: url.trim(),
      ...(token.trim() ? { token: token.trim() } : {}),
    })
      .then(async () => {
        setName("");
        setUrl("");
        setToken("");
        await resource.reload();
        return undefined;
      })
      .catch((cause: unknown) => setAddError(cause));
    setAdding(false);
  };

  const registries = resource.data?.registries;
  const canAdd = name.trim().length > 0 && url.trim().length > 0;

  return (
    <>
      <Hint>
        {t.rich("page.plugins_hint", {
          code: (chunks) => <Code color="text">{chunks}</Code>,
        })}
      </Hint>

      <Pane title={t("add.pane")}>
        <Stack>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1.4fr)_auto] items-end gap-12">
            <Field label={t("field.name")} required>
              <TextInput
                mono
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            <Field label={t("field.url")} required>
              <TextInput
                mono
                value={url}
                placeholder="https://hub.omadia.ai"
                onChange={(event) => setUrl(event.target.value)}
              />
            </Field>
            <Field label={t("field.token")} qualifier={t("field.optional")}>
              <SecretInput
                value={token}
                placeholder={t("field.token_hint")}
                onChange={(event) => setToken(event.target.value)}
              />
            </Field>
            <Button
              variant="primary"
              loading={adding}
              disabled={!canAdd}
              onClick={() => void add()}
            >
              {t("button.add")}
            </Button>
          </div>
          <ActionError error={addError} />
        </Stack>
      </Pane>

      {registries === undefined && resource.loading && (
        <Pane flush title={t("list.pane")}>
          <Stack gap={14} className="p-16" aria-busy="true">
            <Skeleton height={28} />
            <Skeleton height={28} />
          </Stack>
        </Pane>
      )}
      {registries === undefined && !resource.loading && (
        <ErrorBlock
          title={t("list.pane")}
          error={resource.error}
          onRetry={() => void resource.reload()}
        />
      )}
      {registries?.length === 0 && (
        <EmptyState
          title={t("list.pane")}
          message={t("list.empty")}
          hint={t("list.empty_hint")}
        />
      )}
      {registries && registries.length > 0 && (
        <Pane flush title={t("list.pane")} description={t("list.hint")}>
          <TableScroll>
            <Table rowHeight={52}>
              <thead>
                <tr>
                  <Th>{t("field.name")}</Th>
                  <Th>{t("field.url")}</Th>
                  <Th>{t("field.token")}</Th>
                  <Th>{t("list.index")}</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {registries.map((registry) => (
                  <RegistryRow
                    key={registry.name}
                    registry={registry}
                    editing={editing === registry.name}
                    onEdit={setEditing}
                    onReload={resource.reload}
                    onError={setRowError}
                  />
                ))}
              </tbody>
            </Table>
          </TableScroll>
        </Pane>
      )}
      <ActionError error={rowError} />
    </>
  );
}

export function RegistriesScreen() {
  const t = useTranslations("system_registries");
  const tSystem = useTranslations("system");
  const tab = useSearchParams().get("tab") === "mcp" ? "mcp" : "plugins";

  return (
    <Page>
      <PageHeader
        title={t("page.title")}
        description={t("page.description")}
        breadcrumbs={[
          { label: tSystem("crumb.system"), href: "/system/platform" },
          { label: tSystem("crumb.registries"), href: REGISTRIES_PATH },
        ]}
      />
      <Tabs
        aria-label={t("tab.label")}
        value={tab}
        items={[
          {
            value: "plugins",
            label: t("tab.plugins"),
            href: REGISTRIES_PATH,
          },
          {
            value: "mcp",
            label: t("tab.mcp"),
            href: `${REGISTRIES_PATH}?tab=mcp`,
          },
        ]}
      />
      {tab === "plugins" ? <PluginRegistries /> : <McpRegistriesPane />}
    </Page>
  );
}
