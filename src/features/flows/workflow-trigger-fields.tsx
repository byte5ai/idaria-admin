"use client";

import { useTranslations } from "next-intl";

import {
  Checkbox,
  Code,
  Field,
  Hint,
  IconButton,
  Row,
  Select,
  Stack,
  TextInput,
  TextLink,
} from "@/components/ui";

import { nextRowId } from "./condition";
import { ConditionBuilder } from "./condition-builder";
import {
  MAX_PASS_FIELDS,
  MAX_SOURCE_WORKFLOWS,
  type PassRow,
  passRowProblem,
  sourceCandidates,
  WORKFLOW_OUTCOMES,
  type WorkflowOutcome,
  type WorkflowTriggerDraft,
} from "./workflow-trigger";

/** What a filter may read: the ending run (`stepResult`) and its context. */
const FILTER_PATHS = [
  "stepResult.outcome",
  "stepResult.errorCode",
  "stepResult.errorCategory",
  "ctx.input",
  "ctx.steps",
];

export type WorkflowTriggerFieldsProps = {
  value: WorkflowTriggerDraft;
  onChange: (value: WorkflowTriggerDraft) => void;
  /** Library workflows; undefined while they load. */
  workflows: readonly { slug: string; name: string }[] | undefined;
  ownSlug: string;
};

/** ADR 0435 — sources, outcomes, filter and the fields passed on. */
export function WorkflowTriggerFields({
  value,
  onChange,
  workflows,
  ownSlug,
}: WorkflowTriggerFieldsProps) {
  const t = useTranslations("workflows");
  const names = new Map(
    (workflows ?? []).map((item) => [item.slug, item.name]),
  );
  const candidates = sourceCandidates(workflows ?? [], ownSlug, value.sources);
  const full = value.sources.length >= MAX_SOURCE_WORKFLOWS;

  const toggleOutcome = (outcome: WorkflowOutcome, checked: boolean) => {
    const next = checked
      ? [...value.outcomes, outcome]
      : value.outcomes.filter((item) => item !== outcome);
    if (next.length > 0) onChange({ ...value, outcomes: next });
  };

  return (
    <Stack gap={12}>
      <Field
        label={t("workflow_trigger.sources")}
        required
        hint={
          full
            ? t("workflow_trigger.sources_full", { max: MAX_SOURCE_WORKFLOWS })
            : t("workflow_trigger.sources_hint", { max: MAX_SOURCE_WORKFLOWS })
        }
      >
        <Select
          searchable
          key={value.sources.join(",")}
          disabled={full || workflows === undefined}
          aria-label={t("workflow_trigger.sources")}
          placeholder={
            workflows === undefined
              ? t("workflow_trigger.sources_loading")
              : t("workflow_trigger.sources_pick")
          }
          options={candidates.map((item) => ({
            value: item.slug,
            label: item.name,
            description: item.slug,
          }))}
          onChange={(slug: string) =>
            onChange({ ...value, sources: [...value.sources, slug] })
          }
        />
      </Field>
      {value.sources.length > 0 && (
        <Stack gap={4}>
          {value.sources.map((slug) => (
            <div key={slug} className="flex items-start gap-8">
              <span className="flex min-w-0 flex-1 flex-col gap-2">
                <span className="truncate text-13 text-ink">
                  {names.get(slug) ?? slug}
                </span>
                <Code size={12} color="meta" className="truncate">
                  {slug}
                </Code>
                {workflows !== undefined && !names.has(slug) && (
                  <Hint>{t("workflow_trigger.source_unknown")}</Hint>
                )}
              </span>
              <IconButton
                icon="x"
                size={26}
                label={t("workflow_trigger.source_remove", { slug })}
                onClick={() =>
                  onChange({
                    ...value,
                    sources: value.sources.filter((item) => item !== slug),
                  })
                }
              />
            </div>
          ))}
        </Stack>
      )}
      <Stack gap={8}>
        <span className="text-13 font-medium text-meta">
          {t("workflow_trigger.outcomes")}
        </span>
        {WORKFLOW_OUTCOMES.map((outcome) => (
          <Checkbox
            key={outcome}
            label={t(`workflow_trigger.outcome.${outcome}`)}
            checked={value.outcomes.includes(outcome)}
            disabled={
              value.outcomes.length === 1 && value.outcomes[0] === outcome
            }
            onChange={(event) => toggleOutcome(outcome, event.target.checked)}
          />
        ))}
        <Hint>{t("workflow_trigger.outcomes_hint")}</Hint>
      </Stack>
      <ConditionBuilder
        label={t("workflow_trigger.filter")}
        value={value.filter}
        pathOptions={FILTER_PATHS}
        onChange={(filter) => onChange({ ...value, filter })}
      />
      <Hint>{t("workflow_trigger.filter_hint")}</Hint>
      <PassEditor
        rows={value.pass}
        onChange={(pass) => onChange({ ...value, pass })}
      />
    </Stack>
  );
}

function PassEditor({
  rows,
  onChange,
}: {
  rows: readonly PassRow[];
  onChange: (rows: PassRow[]) => void;
}) {
  const t = useTranslations("workflows");
  const setRow = (index: number, patch: Partial<PassRow>) =>
    onChange(
      rows.map((row, position) =>
        position === index ? { ...row, ...patch } : row,
      ),
    );
  return (
    <Stack gap={8}>
      <span className="text-13 font-medium text-meta">
        {t("workflow_trigger.pass")}
      </span>
      {rows.map((row, index) => {
        const problem = passRowProblem(row, rows);
        return (
          <Field
            key={row.id}
            error={
              problem
                ? t(`workflow_trigger.pass_problem.${problem}`)
                : undefined
            }
          >
            <Row gap={8}>
              <TextInput
                mono
                aria-label={t("workflow_trigger.pass_key")}
                placeholder={t("workflow_trigger.pass_key")}
                className="min-w-0 flex-1"
                value={row.key}
                onChange={(event) => setRow(index, { key: event.target.value })}
              />
              <TextInput
                mono
                aria-label={t("workflow_trigger.pass_path")}
                placeholder={t("workflow_trigger.pass_path_example")}
                className="min-w-0 flex-[2]"
                value={row.path}
                onChange={(event) =>
                  setRow(index, { path: event.target.value })
                }
              />
              <IconButton
                icon="x"
                label={t("condition.remove")}
                onClick={() =>
                  onChange(rows.filter((_row, position) => position !== index))
                }
              />
            </Row>
          </Field>
        );
      })}
      <Hint>{t("workflow_trigger.pass_hint", { max: MAX_PASS_FIELDS })}</Hint>
      {rows.length < MAX_PASS_FIELDS ? (
        <TextLink
          icon="plus"
          onClick={() =>
            onChange([...rows, { id: nextRowId(), key: "", path: "" }])
          }
        >
          {t("workflow_trigger.pass_add")}
        </TextLink>
      ) : (
        <Hint>{t("workflow_trigger.pass_full", { max: MAX_PASS_FIELDS })}</Hint>
      )}
    </Stack>
  );
}
