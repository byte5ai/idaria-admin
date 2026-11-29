"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  Button,
  ErrorBlock,
  Field,
  Pane,
  Row,
  Stack,
  Status,
  TextInput,
} from "@/components/ui";
import {
  getInstalledPlugin,
  updateInstalledPluginConfig,
} from "@/lib/core/api";

const PLUGIN_ID = "@idaria/orchestrator";
const CONFIG_KEY = "cli_turn_seconds";
const DEFAULT_SECONDS = 600;
const MIN_SECONDS = 30;
const MAX_SECONDS = 3600;
const WHOLE_NUMBER = /^\d+$/;

type State =
  | { kind: "loading" }
  | { kind: "load_failed"; error: unknown }
  | { kind: "idle" }
  | { kind: "invalid" }
  | { kind: "saving" }
  | { kind: "saved" }
  | { kind: "save_failed"; error: unknown };

/** What the orchestrator applies: it parses with `Number()`, not `parseInt`. */
function readConfigured(config: Record<string, unknown>): string {
  const raw = config[CONFIG_KEY];
  if (raw === undefined || raw === null || raw === "") return "";
  const parsed = Number(String(raw));
  return Number.isFinite(parsed) && parsed > 0 ? String(parsed) : "";
}

function isValid(value: string): boolean {
  if (!WHOLE_NUMBER.test(value)) return false;
  const parsed = Number(value);
  return parsed >= MIN_SECONDS && parsed <= MAX_SECONDS;
}

/**
 * Editable only once the stored value is known: an empty save on an unknown
 * baseline would clear the setting.
 */
export function TurnBudget() {
  const t = useTranslations("system_llm");
  const [value, setValue] = useState("");
  const [state, setState] = useState<State>({ kind: "loading" });
  const mounted = useRef(true);

  const load = useCallback(async () => {
    await getInstalledPlugin(PLUGIN_ID)
      .then((detail) => {
        if (mounted.current) {
          setValue(readConfigured(detail.config));
          setState({ kind: "idle" });
        }
        return detail;
      })
      .catch((error: unknown) => {
        if (mounted.current) setState({ kind: "load_failed", error });
      });
  }, []);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
    };
  }, [load]);

  const locked = state.kind === "loading" || state.kind === "load_failed";

  const save = async () => {
    if (locked) return;
    const trimmed = value.trim();
    if (trimmed !== "" && !isValid(trimmed)) {
      setState({ kind: "invalid" });
      return;
    }
    setState({ kind: "saving" });
    await updateInstalledPluginConfig(PLUGIN_ID, {
      // `null` clears the key: back to environment or default.
      [CONFIG_KEY]: trimmed === "" ? null : trimmed,
    })
      .then((result) => {
        if (mounted.current) setState({ kind: "saved" });
        return result;
      })
      .catch((error: unknown) => {
        if (mounted.current) setState({ kind: "save_failed", error });
      });
  };

  return (
    <Pane
      title={t("budget.pane")}
      description={t("budget.hint", { default: DEFAULT_SECONDS })}
    >
      <Stack>
        <Row gap={8} align="end">
          <Field
            label={t("budget.label")}
            error={
              state.kind === "invalid"
                ? t("budget.invalid", { min: MIN_SECONDS, max: MAX_SECONDS })
                : undefined
            }
          >
            <TextInput
              className="w-180"
              inputMode="numeric"
              value={value}
              disabled={locked}
              placeholder={String(DEFAULT_SECONDS)}
              onChange={(event) => {
                setValue(event.target.value);
                setState({ kind: "idle" });
              }}
            />
          </Field>
          <Button
            variant="primary"
            loading={state.kind === "saving"}
            disabled={locked}
            onClick={() => void save()}
          >
            {t("budget.save")}
          </Button>
          {state.kind === "saved" && (
            <Status tone="ok">{t("budget.saved")}</Status>
          )}
        </Row>
        {state.kind === "load_failed" && (
          <ErrorBlock
            error={state.error}
            what={t("budget.load_failed")}
            onRetry={() => {
              setState({ kind: "loading" });
              void load();
            }}
          />
        )}
        {state.kind === "save_failed" && (
          <ErrorBlock error={state.error} what={t("budget.save_failed")} />
        )}
      </Stack>
    </Pane>
  );
}
