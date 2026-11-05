"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";

import {
  Field,
  Hint,
  IconButton,
  Row,
  Segmented,
  Select,
  Spacer,
  Stack,
  TextArea,
  TextInput,
  TextLink,
} from "@/components/ui";

import { safeJson } from "./api";
import {
  buildCondition,
  CONDITION_OPS,
  CONDITION_PATHS,
  type ConditionOp,
  type ConditionRow,
  type ConditionState,
  nextRowId,
  parseCondition,
} from "./condition";

export type ConditionBuilderProps = {
  label: string;
  value: string;
  onChange: (json: string) => void;
  /** Dot paths the path field proposes. */
  pathOptions?: readonly string[];
};

const OPS_WITH_SIGN = new Set<ConditionOp>(["gt", "lt", "gte", "lte"]);

/** Predicate as rows. What rows cannot show opens as raw JSON, nothing is lost. */
export function ConditionBuilder({
  label,
  value,
  onChange,
  pathOptions = CONDITION_PATHS,
}: ConditionBuilderProps) {
  const t = useTranslations("workflows");
  const listId = useId();
  const [state, setState] = useState<ConditionState>(() =>
    parseCondition(value),
  );
  const [seen, setSeen] = useState(value);

  // Adopt a value that changed from outside, for example another step.
  if (value !== seen) {
    setSeen(value);
    if (buildCondition(state) !== (value ?? "").trim()) {
      setState(parseCondition(value));
    }
  }

  const commit = (next: ConditionState) => {
    const built = buildCondition(next);
    setState(next);
    setSeen(built);
    onChange(built);
  };

  const setRow = (index: number, patch: Partial<ConditionRow>) =>
    commit({
      ...state,
      rows: state.rows.map((row, position) =>
        position === index ? { ...row, ...patch } : row,
      ),
    });

  const toggleMode = () => {
    if (state.mode === "rows") {
      commit({
        ...state,
        mode: "raw",
        raw: buildCondition({ ...state, mode: "rows" }),
      });
      return;
    }
    commit(parseCondition(state.raw));
  };

  const rawBroken =
    state.mode === "raw" &&
    state.raw.trim().length > 0 &&
    safeJson(state.raw) === undefined;

  return (
    <Stack>
      <Row gap={12} justify="between">
        <span className="text-13 font-medium text-meta">{label}</span>
        <Spacer />
        {state.mode === "rows" && state.rows.length > 1 && (
          <Segmented
            aria-label={t("condition.combiner")}
            value={state.combiner}
            onChange={(combiner) => commit({ ...state, combiner })}
            options={[
              { value: "and", label: t("condition.and") },
              { value: "or", label: t("condition.or") },
            ]}
          />
        )}
        <TextLink onClick={toggleMode}>
          {state.mode === "rows" ? t("condition.raw") : t("condition.simple")}
        </TextLink>
      </Row>
      {state.mode === "raw" ? (
        <Field error={rawBroken ? t("condition.raw_invalid") : undefined}>
          <TextArea
            mono
            rows={4}
            aria-label={label}
            placeholder='{"op":"and","args":[…]}'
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
                list={listId}
                aria-label={t("condition.path")}
                className="min-w-140 flex-1"
                placeholder="stepResult.approved"
                value={row.path}
                onChange={(event) =>
                  setRow(index, { path: event.target.value })
                }
              />
              <Select
                aria-label={t("condition.operator")}
                className="w-120"
                value={row.op}
                onChange={(op) => setRow(index, { op })}
                options={CONDITION_OPS.map((op) => ({
                  value: op,
                  label: t(`condition.op_${op}`),
                  mono: OPS_WITH_SIGN.has(op),
                }))}
              />
              {row.op !== "exists" && (
                <TextInput
                  mono
                  aria-label={t("condition.value")}
                  className="w-120"
                  placeholder={
                    row.op === "in"
                      ? "a, b, c"
                      : row.op === "matches"
                        ? "^ok$"
                        : "true"
                  }
                  value={row.value}
                  onChange={(event) =>
                    setRow(index, { value: event.target.value })
                  }
                />
              )}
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
          <datalist id={listId}>
            {pathOptions.map((path) => (
              <option key={path} value={path} />
            ))}
          </datalist>
          {state.rows.length === 0 && <Hint>{t("condition.empty")}</Hint>}
          <TextLink
            icon="plus"
            onClick={() =>
              commit({
                ...state,
                rows: [
                  ...state.rows,
                  { id: nextRowId(), path: "", op: "eq", value: "" },
                ],
              })
            }
          >
            {t("condition.add")}
          </TextLink>
        </>
      )}
    </Stack>
  );
}
