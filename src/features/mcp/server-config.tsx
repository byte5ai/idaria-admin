"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Checkbox,
  DegradedSection,
  Field,
  Hint,
  Pane,
  Row,
  SecretInput,
  Stack,
  Status,
  TextInput,
} from "@/components/ui";
import {
  getMcpServerConfig,
  saveMcpServerConfig,
} from "@/lib/core/agent-builder";
import { useResource } from "@/lib/use-resource";

import { McpError } from "./mcp-error";

export function ServerConfig({
  serverId,
  missing,
  onSaved,
}: {
  serverId: string;
  /** Required fields a failed Discover reported as empty. */
  missing: readonly string[];
  onSaved: () => Promise<void>;
}) {
  const t = useTranslations("mcp");
  const config = useResource(() => getMcpServerConfig(serverId), [serverId]);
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
  if (!data || data.schema.length === 0) return null;

  const schema = data.schema.map((field) => ({
    ...field,
    secret: flags[field.key] ?? field.secret,
  }));
  const valueOf = (key: string) =>
    values[key] ?? String(data.config[key] ?? "");

  const save = async () => {
    setBusy(true);
    setSaved(false);
    setError(undefined);
    const plain = Object.fromEntries(
      schema
        .filter((field) => !field.secret)
        .map((field) => [field.key, valueOf(field.key)]),
    );
    const vault = Object.fromEntries(
      schema
        .filter((field) => field.secret && secrets[field.key])
        .map((field) => [field.key, secrets[field.key] ?? ""]),
    );
    await saveMcpServerConfig(serverId, {
      schema,
      config: plain,
      secrets: vault,
    })
      .then(async () => {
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

  return (
    <Pane title={t("config.title")} description={t("config.description")}>
      <Stack>
        {schema.map((field) => (
          <Field
            key={field.key}
            label={field.label}
            required={field.required}
            qualifier={`{${field.key}}`}
            error={
              missing.includes(field.key) ? t("config.missing") : undefined
            }
            aside={
              <Checkbox
                label={t("config.secret")}
                checked={field.secret}
                onChange={(event) =>
                  setFlags({ ...flags, [field.key]: event.target.checked })
                }
              />
            }
          >
            {field.secret ? (
              <SecretInput
                stored={data.secretsSet[field.key]}
                storedLabel={t("config.secret_stored")}
                value={secrets[field.key] ?? ""}
                onChange={(event) =>
                  setSecrets({ ...secrets, [field.key]: event.target.value })
                }
              />
            ) : (
              <TextInput
                type={field.type === "number" ? "number" : "text"}
                value={valueOf(field.key)}
                onChange={(event) =>
                  setValues({ ...values, [field.key]: event.target.value })
                }
              />
            )}
          </Field>
        ))}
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
        {Boolean(error) && <McpError error={error} />}
      </Stack>
    </Pane>
  );
}
