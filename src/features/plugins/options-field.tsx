"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  Button,
  Checkbox,
  ErrorBlock,
  Field,
  Hint,
  Row,
  Skeleton,
  Stack,
  TextInput,
  TextLink,
} from "@/components/ui";
import {
  fetchSetupFieldOptions,
  patchInstalledConfig,
  type SetupOption,
} from "@/lib/core/api";

type Status = "loading" | "loaded" | "degraded";

function parseStored(raw: string | undefined): string[] {
  if (!raw) return [];
  const text = raw.trim();
  if (!text.startsWith("[")) {
    return text
      .split(/[\s,]+/)
      .map((entry) => entry.trim())
      .filter(Boolean);
  }
  try {
    const parsed: unknown = JSON.parse(text);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

/** Choices served by the running plugin, saved separately from the form. */
export function OptionsField({
  pluginId,
  fieldKey,
  label,
  storedValue,
  onSaved,
}: {
  pluginId: string;
  fieldKey: string;
  label: string;
  storedValue: string | undefined;
  onSaved: (activation: unknown) => void;
}) {
  const t = useTranslations("plugins");
  const [selected, setSelected] = useState<string[]>([]);
  const [freeText, setFreeText] = useState("");
  const [options, setOptions] = useState<SetupOption[] | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [reason, setReason] = useState<unknown>(undefined);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<unknown>(undefined);
  const hydrated = useRef(false);

  useEffect(() => {
    if (hydrated.current || storedValue === undefined) return;
    hydrated.current = true;
    const values = parseStored(storedValue);
    setSelected(values);
    setFreeText(values.join(", "));
  }, [storedValue]);

  const load = useCallback(async () => {
    await fetchSetupFieldOptions(pluginId, fieldKey)
      .then((next) => {
        setOptions(next);
        setStatus("loaded");
        return next;
      })
      .catch((cause: unknown) => {
        setReason(cause);
        setStatus("degraded");
      });
  }, [pluginId, fieldKey]);

  useEffect(() => {
    void load();
  }, [load]);

  const groups = useMemo(() => {
    const map = new Map<string, SetupOption[]>();
    for (const option of options ?? []) {
      const key = option.group ?? "";
      map.set(key, [...(map.get(key) ?? []), option]);
    }
    return [...map.entries()];
  }, [options]);

  const save = async () => {
    setSaving(true);
    setSaved(false);
    setError(undefined);
    const values =
      status === "degraded"
        ? freeText
            .split(/[\s,]+/)
            .map((entry) => entry.trim())
            .filter(Boolean)
        : selected;
    await patchInstalledConfig(pluginId, { [fieldKey]: values })
      .then((result) => {
        setSaved(true);
        onSaved(result.activation);
        return result;
      })
      .catch((cause: unknown) => setError(cause));
    setSaving(false);
  };

  const heading = t("setup.from_plugin", { label });

  return (
    <Stack gap={8}>
      {status === "loading" && (
        <>
          <span className="text-13 font-medium text-meta">{heading}</span>
          <Skeleton height={42} />
        </>
      )}
      {status === "degraded" && (
        <Field label={heading} hint={t("setup.options_unavailable")}>
          <TextInput
            mono
            value={freeText}
            placeholder="id-1, id-2"
            onChange={(event) => {
              setSaved(false);
              setFreeText(event.target.value);
            }}
          />
        </Field>
      )}
      {status === "degraded" && <ErrorBlock error={reason} />}
      {status === "loaded" && (
        <>
          <span className="text-13 font-medium text-meta">{heading}</span>
          {(options ?? []).length === 0 ? (
            <Hint>{t("setup.no_options")}</Hint>
          ) : (
            groups.map(([group, entries]) => (
              <Stack key={group || "none"} gap={8}>
                {group && <Hint>{group}</Hint>}
                {entries.map((option) => (
                  <Checkbox
                    key={option.value}
                    checked={selected.includes(option.value)}
                    label={option.label}
                    onChange={() => {
                      setSaved(false);
                      setSelected((current) =>
                        current.includes(option.value)
                          ? current.filter((item) => item !== option.value)
                          : [...current, option.value],
                      );
                    }}
                  />
                ))}
              </Stack>
            ))
          )}
        </>
      )}
      {status !== "loading" && (
        <Row gap={12}>
          <Button size={32} loading={saving} onClick={() => void save()}>
            {status === "loaded"
              ? t("setup.save_selection_count", { count: selected.length })
              : t("setup.save_selection")}
          </Button>
          <TextLink
            icon="refresh"
            onClick={() => {
              setStatus("loading");
              void load();
            }}
          >
            {t("setup.refresh_list")}
          </TextLink>
          <Hint>{saved ? t("setup.saved") : t("setup.restart_note")}</Hint>
        </Row>
      )}
      {error !== undefined && <ErrorBlock error={error} />}
    </Stack>
  );
}
