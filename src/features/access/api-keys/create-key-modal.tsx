"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import {
  Button,
  Checkbox,
  Field,
  Hint,
  Modal,
  Skeleton,
  Stack,
  TextInput,
} from "@/components/ui";
import {
  type ApiKeyScopeCatalog,
  createApiKey,
  type CreateApiKeyResult,
  listApiKeyScopes,
} from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { KeyError } from "./key-error";
import {
  endOfLocalDay,
  expiryBounds,
  parseTools,
  RATE_DEFAULT,
  RATE_MAX,
  RATE_MIN,
  SCOPE_HELP,
  TOOL_NAME_PATTERN,
} from "./key-text";

const CHAT_SCOPE = "chat:write";
const FALLBACK: ApiKeyScopeCatalog = {
  scopes: [CHAT_SCOPE],
  mcpWritePrefix: "mcp:write:",
};

function parseRate(raw: string): number | null | undefined {
  const value = raw.trim();
  if (value === "") return undefined;
  const number = Number(value);
  return Number.isInteger(number) && number >= RATE_MIN && number <= RATE_MAX
    ? number
    : null;
}

export type CreateKeyModalProps = {
  onClose: () => void;
  onCreated: (created: CreateApiKeyResult) => void;
};

export function CreateKeyModal({ onClose, onCreated }: CreateKeyModalProps) {
  const t = useTranslations("api_keys");
  const tGlobal = useTranslations("global");
  const catalog = useResource(listApiKeyScopes);
  const [label, setLabel] = useState("");
  const [rate, setRate] = useState("");
  const [expiry, setExpiry] = useState("");
  const [expiryInvalid, setExpiryInvalid] = useState(false);
  const [bounds] = useState(expiryBounds);
  const [selected, setSelected] = useState<ReadonlySet<string>>(
    new Set([CHAT_SCOPE]),
  );
  const [toolsRaw, setToolsRaw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(undefined);

  const failed = catalog.error != null && !catalog.data;
  const scopeList = catalog.data ?? (failed ? FALLBACK : undefined);
  const prefix = scopeList?.mcpWritePrefix ?? FALLBACK.mcpWritePrefix;
  const rateValue = parseRate(rate);
  const tools = useMemo(() => parseTools(toolsRaw), [toolsRaw]);
  const toolsInvalid = tools.some((name) => !TOOL_NAME_PATTERN.test(name));
  const scopes = [...selected, ...tools.map((name) => `${prefix}${name}`)];
  const canSubmit =
    scopes.length > 0 &&
    rateValue !== null &&
    !toolsInvalid &&
    !expiryInvalid &&
    !busy;

  const toggleScope = (scope: string, checked: boolean) => {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(scope);
      else next.delete(scope);
      return next;
    });
  };

  const changeExpiry = (value: string) => {
    const end = endOfLocalDay(value);
    setExpiry(value);
    setExpiryInvalid(
      value !== "" &&
        (end === undefined || value < bounds.min || value > bounds.max),
    );
  };

  const submit = async () => {
    if (!canSubmit) return;
    const expiresAt = endOfLocalDay(expiry);
    setBusy(true);
    setError(undefined);
    await createApiKey({
      ...(label.trim() ? { label: label.trim() } : {}),
      ...(rateValue !== undefined && rateValue !== null
        ? { rateLimitPerMinute: rateValue }
        : {}),
      scopes,
      ...(expiresAt !== undefined ? { expiresAt } : {}),
    })
      .then((created) => {
        onCreated(created);
        return created;
      })
      .catch((cause: unknown) => setError(cause));
    setBusy(false);
  };

  return (
    <Modal
      open
      width={520}
      title={t("create.title")}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {tGlobal("button.cancel")}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!canSubmit}
            onClick={() => void submit()}
          >
            {t("create.submit")}
          </Button>
        </>
      }
    >
      <Stack>
        <Field label={t("create.label")}>
          <TextInput
            value={label}
            maxLength={120}
            onChange={(event) => setLabel(event.target.value)}
          />
        </Field>
        <Field
          label={t("create.rate")}
          hint={t("create.rate_hint", { default: RATE_DEFAULT })}
          error={rateValue === null ? t("validation.rate") : undefined}
        >
          <TextInput
            type="number"
            min={RATE_MIN}
            max={RATE_MAX}
            placeholder={String(RATE_DEFAULT)}
            value={rate}
            onChange={(event) => setRate(event.target.value)}
          />
        </Field>
        <Field
          label={t("create.expiry")}
          hint={t("create.expiry_hint")}
          error={expiryInvalid ? t("validation.expiry") : undefined}
        >
          <TextInput
            type="date"
            min={bounds.min}
            max={bounds.max}
            value={expiry}
            onChange={(event) => changeExpiry(event.target.value)}
          />
        </Field>
        <Field
          label={t("create.scopes")}
          error={scopes.length === 0 ? t("validation.scopes") : undefined}
        >
          <Stack gap={8}>
            {!scopeList && <Skeleton height={42} />}
            {scopeList?.scopes.map((scope) => (
              <Checkbox
                key={scope}
                checked={selected.has(scope)}
                label={<span className="font-mono text-13">{scope}</span>}
                description={t(`scope_help.${SCOPE_HELP[scope] ?? "plugin"}`)}
                onChange={(event) => toggleScope(scope, event.target.checked)}
              />
            ))}
            {failed && <Hint>{t("create.scopes_fallback")}</Hint>}
          </Stack>
        </Field>
        <Field
          label={t("create.tools")}
          hint={t("create.tools_hint", { prefix })}
          error={toolsInvalid ? t("validation.tools") : undefined}
        >
          <TextInput
            mono
            value={toolsRaw}
            onChange={(event) => setToolsRaw(event.target.value)}
          />
        </Field>
        {error != null && <KeyError error={error} />}
      </Stack>
    </Modal>
  );
}
