"use client";

import { useTranslations } from "next-intl";

import {
  Callout,
  ErrorBlock,
  Hint,
  Pane,
  Skeleton,
  Stack,
  Status,
  Switch,
} from "@/components/ui";
import { Disclosure } from "@/features/workbench/disclosure";

import type { Program } from "./create-logic";

export function StepPrograms({
  programs,
  error,
  chosen,
  disabled,
  onToggle,
  onRetry,
}: {
  /** Absent while loading. */
  programs: readonly Program[] | undefined;
  error: unknown;
  chosen: ReadonlySet<string>;
  disabled: boolean;
  onToggle: (id: string) => void;
  onRetry: () => void;
}) {
  const t = useTranslations("agent_create");
  if (!programs) {
    return error === undefined ? (
      <Skeleton height={240} />
    ) : (
      <ErrorBlock
        title={t("programs.load_error")}
        error={error}
        onRetry={onRetry}
      />
    );
  }
  const main = programs.filter((program) => !program.further);
  const further = programs.filter((program) => program.further);
  const row = (program: Program) => {
    const name = program.textKey
      ? t(`program.${program.textKey}_name`)
      : program.name;
    const on = chosen.has(program.id);
    return (
      <div
        key={program.id}
        className="flex items-center justify-between gap-16 border-b border-b-line px-20 py-14"
      >
        <div className="flex min-w-0 flex-col gap-2">
          <span className="text-14 font-medium text-ink">{name}</span>
          {program.textKey && (
            <span className="text-13 text-text">
              {t(`program.${program.textKey}_description`)}
            </span>
          )}
          {program.recommended && (
            <span className="text-13 text-meta">
              {t("programs.recommended")}
            </span>
          )}
        </div>
        <div className="flex items-center gap-14">
          <Status tone={on ? "ok" : "rest"}>
            {t(on ? "programs.on" : "programs.off")}
          </Status>
          <Switch
            aria-label={name}
            checked={on}
            disabled={disabled}
            onChange={() => onToggle(program.id)}
          />
        </div>
      </div>
    );
  };
  return (
    <Stack gap={16}>
      <Pane flush>
        {main.length === 0 && (
          <div className="p-18">
            <Hint>{t("programs.empty")}</Hint>
          </div>
        )}
        {main.map(row)}
      </Pane>
      {further.length > 0 && (
        <Disclosure
          label={t("programs.further", { count: further.length })}
          defaultOpen={further.some((program) => chosen.has(program.id))}
        >
          <Pane flush>{further.map(row)}</Pane>
        </Disclosure>
      )}
      <Callout title={t("programs.note_title")}>{t("programs.note")}</Callout>
    </Stack>
  );
}
