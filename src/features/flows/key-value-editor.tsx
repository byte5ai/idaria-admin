"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Field,
  Hint,
  IconButton,
  Row,
  Spacer,
  Stack,
  TextArea,
  TextInput,
  TextLink,
} from "@/components/ui";

import { safeJson } from "./api";
import { coerceValue, nextRowId } from "./condition";

type KvRow = { id: string; key: string; value: string };

type KvState = { mode: "rows" | "raw"; rows: KvRow[]; raw: string };

const isScalar = (value: unknown) =>
  value === null || ["string", "number", "boolean"].includes(typeof value);

function parseValue(json: string): KvState {
  const base: KvState = { mode: "rows", rows: [], raw: "" };
  const text = (json ?? "").trim();
  if (!text) return base;
  const parsed = safeJson(text);
  if (parsed === undefined) return { ...base, mode: "raw", raw: json };
  const pretty = JSON.stringify(parsed, null, 2);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ...base, mode: "raw", raw: pretty };
  }
  const entries = Object.entries(parsed as Record<string, unknown>);
  if (!entries.every(([, value]) => isScalar(value))) {
    return { ...base, mode: "raw", raw: pretty };
  }
  return {
    ...base,
    rows: entries.map(([key, value]) => ({
      id: nextRowId(),
      key,
      value: JSON.stringify(value),
    })),
  };
}

function build(state: KvState): string {
  if (state.mode === "raw") return state.raw.trim();
  const usable = state.rows.filter((row) => row.key.trim().length > 0);
  if (usable.length === 0) return "";
  const object: Record<string, unknown> = {};
  for (const row of usable) object[row.key.trim()] = coerceValue(row.value);
  return JSON.stringify(object);
}

export type KeyValueEditorProps = {
  label: string;
  value: string;
  onChange: (json: string) => void;
};

/** Action input as rows. Nested shapes stay in raw JSON. */
export function KeyValueEditor({
  label,
  value,
  onChange,
}: KeyValueEditorProps) {
  const t = useTranslations("workflows");
  const [state, setState] = useState<KvState>(() => parseValue(value));
  const [seen, setSeen] = useState(value);

  if (value !== seen) {
    setSeen(value);
    if (build(state) !== (value ?? "").trim()) setState(parseValue(value));
  }

  const commit = (next: KvState) => {
    const built = build(next);
    setState(next);
    setSeen(built);
    onChange(built);
  };

  const setRow = (index: number, patch: Partial<KvRow>) =>
    commit({
      ...state,
      rows: state.rows.map((row, position) =>
        position === index ? { ...row, ...patch } : row,
      ),
    });

  const rawBroken =
    state.mode === "raw" &&
    state.raw.trim().length > 0 &&
    safeJson(state.raw) === undefined;

  return (
    <Stack>
      <Row gap={12}>
        <span className="text-13 font-medium text-meta">{label}</span>
        <Spacer />
        <TextLink
          onClick={() =>
            commit(
              state.mode === "rows"
                ? {
                    ...state,
                    mode: "raw",
                    raw: build({ ...state, mode: "rows" }) || "{}",
                  }
                : parseValue(state.raw),
            )
          }
        >
          {state.mode === "rows" ? t("condition.raw") : t("condition.simple")}
        </TextLink>
      </Row>
      {state.mode === "raw" ? (
        <Field error={rawBroken ? t("condition.raw_invalid") : undefined}>
          <TextArea
            mono
            rows={4}
            aria-label={label}
            value={state.raw}
            onChange={(event) => commit({ ...state, raw: event.target.value })}
          />
        </Field>
      ) : (
        <>
          {state.rows.map((row, index) => (
            <Row key={row.id} gap={8}>
              <TextInput
                mono
                aria-label={t("kv.key")}
                placeholder={t("kv.key")}
                className="min-w-0 flex-1"
                value={row.key}
                onChange={(event) => setRow(index, { key: event.target.value })}
              />
              <TextInput
                mono
                aria-label={t("kv.value")}
                placeholder={t("kv.value")}
                className="min-w-0 flex-1"
                value={row.value}
                onChange={(event) =>
                  setRow(index, { value: event.target.value })
                }
              />
              <IconButton
                icon="x"
                label={t("condition.remove")}
                onClick={() =>
                  commit({
                    ...state,
                    rows: state.rows.filter(
                      (_row, position) => position !== index,
                    ),
                  })
                }
              />
            </Row>
          ))}
          {state.rows.length > 0 && <Hint>{t("kv.hint")}</Hint>}
          <TextLink
            icon="plus"
            onClick={() =>
              commit({
                ...state,
                rows: [...state.rows, { id: nextRowId(), key: "", value: "" }],
              })
            }
          >
            {t("kv.add")}
          </TextLink>
        </>
      )}
    </Stack>
  );
}
