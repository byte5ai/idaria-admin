"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Checkbox,
  DegradedSection,
  Field,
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
  getMcpServerConfig,
  type McpConfigField,
  type McpTransport,
  saveMcpServerConfig,
} from "@/lib/core/agent-builder";
import { ApiError } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { McpError } from "./mcp-error";
import { EnvFieldAdder } from "./server-config-adder";
import {
  configToSave,
  isConfigErrorCode,
  refusedConfigKey,
} from "./server-config-lib";

export function ServerConfig({
  serverId,
  transport,
  missing,
  onSaved,
}: {
  serverId: string;
  transport: McpTransport;
  /** Required fields a failed Discover reported as empty. */
  missing: readonly string[];
  onSaved: () => Promise<void>;
}) {
  const t = useTranslations("mcp");
  const config = useResource(() => getMcpServerConfig(serverId), [serverId]);
  // #2414: a stdio server declares its own fields (environment variables);
  // for http/sse they follow the endpoint and header placeholders.
  const stdio = transport === "stdio";
  const [fields, setFields] = useState<McpConfigField[] | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<unknown>();

  if (config.error && !config.data) {
    return (
      <DegradedSection
        title={t("config.title")}
        reason={t("error.config_failed")}
        onRetry={() => void config.reload()}
      />
    );
  }
  const data = config.data;
  if (!data) return null;
  const declared = fields ?? data.schema;
  if (declared.length === 0 && !stdio) return null;

  const schema = declared.map((field) => ({
    ...field,
    secret: flags[field.key] ?? field.secret,
  }));
  const valueOf = (key: string) =>
    values[key] ?? String(data.config[key] ?? "");

  const edit = (next: McpConfigField[]) => {
    setFields(next);
    setSaved(false);
  };

  const save = async () => {
    setBusy(true);
    setSaved(false);
    setError(undefined);
    await saveMcpServerConfig(serverId, configToSave(schema, valueOf, secrets))
      .then(async () => {
        setFields(null);
        setSecrets({});
        setValues({});
        setFlags({});
        setSaved(true);
        await config.reload();
        await onSaved();
        return schema;
      })
      .catch((cause: unknown) => setError(cause));
    setBusy(false);
  };

  const code = error instanceof ApiError ? error.code : null;
  const refusedKey =
    error instanceof ApiError ? refusedConfigKey(error.body) : null;

  return (
    <Pane
      title={stdio ? t("config.env_title") : t("config.title")}
      description={
        stdio ? t("config.env_description") : t("config.description")
      }
    >
      <Stack>
        {schema.map((field) => (
          <Field
            key={field.key}
            label={field.label}
            required={field.required}
            qualifier={stdio ? field.key : `{${field.key}}`}
            error={
              missing.includes(field.key) ? t("config.missing") : undefined
            }
            aside={
              <Row gap={8}>
                <Checkbox
                  label={t("config.secret")}
                  checked={field.secret}
                  disabled={busy}
                  onChange={(event) => {
                    setFlags({ ...flags, [field.key]: event.target.checked });
                    setSaved(false);
                  }}
                />
                {stdio && (
                  <IconButton
                    icon="x"
                    size={26}
                    label={t("config.remove", { key: field.key })}
                    disabled={busy}
                    onClick={() =>
                      edit(declared.filter((f) => f.key !== field.key))
                    }
                  />
                )}
              </Row>
            }
          >
            {field.secret ? (
              <SecretInput
                stored={data.secretsSet[field.key]}
                storedLabel={t("config.secret_stored")}
                value={secrets[field.key] ?? ""}
                disabled={busy}
                onChange={(event) => {
                  setSecrets({ ...secrets, [field.key]: event.target.value });
                  setSaved(false);
                }}
              />
            ) : (
              <TextInput
                type={field.type === "number" ? "number" : "text"}
                value={valueOf(field.key)}
                disabled={busy}
                onChange={(event) => {
                  setValues({ ...values, [field.key]: event.target.value });
                  setSaved(false);
                }}
              />
            )}
          </Field>
        ))}
        {stdio && schema.length === 0 && <Hint>{t("config.env_empty")}</Hint>}
        {stdio && (
          <EnvFieldAdder
            taken={schema.map((field) => field.key)}
            disabled={busy}
            onAdd={(field) => edit([...declared, field])}
          />
        )}
        <Hint>{t("config.storage_hint")}</Hint>
        <Row gap={12}>
          <Button
            variant="primary"
            size={32}
            loading={busy}
            onClick={() => void save()}
          >
            {t("button.save")}
          </Button>
          {saved && <Status tone="ok">{t("config.saved")}</Status>}
        </Row>
        {Boolean(error) && (
          <McpError
            error={error}
            {...(isConfigErrorCode(code)
              ? { what: t(`config.error.${code}`, { key: refusedKey ?? "" }) }
              : {})}
          />
        )}
      </Stack>
    </Pane>
  );
}
