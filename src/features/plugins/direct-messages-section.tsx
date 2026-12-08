"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useMemo } from "react";

import {
  Checkbox,
  Field,
  Hint,
  IconButton,
  InlineNotice,
  Row,
  Segmented,
  Select,
  Stack,
  Status,
  Switch,
  TextInput,
} from "@/components/ui";
import { listOperatorAgents } from "@/lib/core/agents";
import { useResource } from "@/lib/use-resource";

import { zoneChoices } from "../flows/cron";
import { shortDateTime } from "../shared/date-text";
import { channelName } from "./channel-names";
import {
  DAILY_LIMIT_PER_RECIPIENT_MAX,
  type DirectMessagesGrantView,
  type PolicyDraft,
  type PolicyProblem,
  policyProblems,
  reachGaps,
  toggledWeekday,
  WEEKDAYS,
} from "./direct-messages-policy";
import { DirectoryPersonSearch, useDirectoryNames } from "./directory-people";

/** A whole number from a field, `null` when it is empty. */
function numberOrNull(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : Number.NaN;
}

function useProblemText() {
  const t = useTranslations("plugins");
  return (problem: PolicyProblem) => t(`direct_messages.problem_${problem}`);
}

/** The policy in one sentence: who may write to whom, how often and when. */
function Effect({
  draft,
  agentName,
}: {
  draft: PolicyDraft;
  agentName: (slug: string) => string;
}) {
  const t = useTranslations("plugins");
  const format = useFormatter();
  const days = draft.window.weekdays
    .map((day) => t(`direct_messages.weekday_short_${day}`))
    .join(", ");
  return (
    <Hint>
      {t("direct_messages.effect", {
        agents: format.list(draft.agents.map(agentName)),
        channels: format.list(draft.channelTypes.map(channelName)),
        mode: draft.mode,
        people: draft.personIds.length,
        perRecipient: draft.dailyLimitPerRecipient,
        total: draft.dailyLimitTotal ?? 0,
        hasTotal: draft.dailyLimitTotal === null ? "no" : "yes",
        days,
        from: draft.window.from,
        until: draft.window.until,
        zone: draft.window.timezone,
      })}
    </Hint>
  );
}

/** Who the plugin may write to: named people, or the whole directory. */
function Recipients({
  draft,
  disabled,
  onChange,
}: {
  draft: PolicyDraft;
  disabled: boolean;
  onChange: (next: Partial<PolicyDraft>) => void;
}) {
  const t = useTranslations("plugins");
  const names = useDirectoryNames(draft.personIds);
  const unnamed = draft.personIds.filter((id) => !names.has(id)).length;
  return (
    <Field label={t("direct_messages.recipients")}>
      <Stack gap={10}>
        <Segmented
          aria-label={t("direct_messages.recipients")}
          value={draft.mode}
          onChange={(mode) => onChange({ mode })}
          options={[
            { value: "list", label: t("direct_messages.mode_list") },
            { value: "directory", label: t("direct_messages.mode_directory") },
          ]}
        />
        {draft.mode === "directory" ? (
          <InlineNotice
            tone="warn"
            title={t("direct_messages.directory_title")}
          >
            {t("direct_messages.directory_body")}
          </InlineNotice>
        ) : (
          <Stack gap={6}>
            {draft.personIds.length === 0 && (
              <Hint>{t("direct_messages.list_empty")}</Hint>
            )}
            {draft.personIds.map((id) => {
              const person = names.get(id);
              if (person === undefined) return null;
              return (
                <Row key={id} gap={8}>
                  <span className="text-14 text-ink">
                    {person?.name ?? t("direct_messages.person_gone")}
                  </span>
                  {person?.mail && (
                    <span className="text-13 text-meta">{person.mail}</span>
                  )}
                  <IconButton
                    icon="x"
                    label={t("direct_messages.remove_person", {
                      name: person?.name ?? "",
                    })}
                    disabled={disabled}
                    onClick={() =>
                      onChange({
                        personIds: draft.personIds.filter(
                          (entry) => entry !== id,
                        ),
                      })
                    }
                  />
                </Row>
              );
            })}
            {unnamed > 0 && (
              <Hint>
                {t("direct_messages.more_people", { count: unnamed })}
              </Hint>
            )}
            <DirectoryPersonSearch
              exclude={draft.personIds}
              disabled={disabled}
              onPick={(person) =>
                onChange({ personIds: [...draft.personIds, person.id] })
              }
            />
          </Stack>
        )}
      </Stack>
    </Field>
  );
}

/**
 * ADR-0420 — the policy editor of `permissions.direct_messages`. Starts from
 * what is granted; a plugin that asks gets nothing until the operator
 * switches it on, and a grant without people, agents or channels reaches
 * nobody (the first stage of a rollout; a dry run already works there).
 */
export function DirectMessagesSection({
  dm,
  draft,
  disabled,
  onChange,
}: {
  dm: DirectMessagesGrantView;
  draft: PolicyDraft;
  disabled: boolean;
  onChange: (next: PolicyDraft) => void;
}) {
  const t = useTranslations("plugins");
  const format = useFormatter();
  const problemText = useProblemText();
  const agents = useResource(() => listOperatorAgents(), []);
  const agentList = useMemo(() => agents.data?.agents ?? [], [agents.data]);
  const agentName = (slug: string) =>
    agentList.find((agent) => agent.slug === slug)?.name ?? slug;
  const declared = dm.declared?.channels ?? [];
  const problems = policyProblems(draft);
  const gaps = reachGaps(draft);
  const set = (patch: Partial<PolicyDraft>) => onChange({ ...draft, ...patch });
  const setWindow = (patch: Partial<PolicyDraft["window"]>) =>
    set({ window: { ...draft.window, ...patch } });
  const problem = (...keys: PolicyProblem[]) => {
    const found = problems.find((entry) => keys.includes(entry));
    return found ? problemText(found) : undefined;
  };
  // Agents on record that this instance no longer lists stay visible.
  const agentSlugs = [
    ...agentList.map((agent) => agent.slug),
    ...draft.agents.filter(
      (slug) => !agentList.some((agent) => agent.slug === slug),
    ),
  ];

  return (
    <Stack gap={12}>
      <Stack gap={4}>
        <span className="text-14 font-medium text-ink">
          {t("direct_messages.title")}
        </span>
        <Hint>{t("direct_messages.intro")}</Hint>
        {dm.declared && (
          <Hint>
            {t("direct_messages.reason", { reason: dm.declared.reason })}
          </Hint>
        )}
      </Stack>
      {dm.unreadable && (
        <InlineNotice tone="warn" title={t("direct_messages.unreadable_title")}>
          {t("direct_messages.unreadable_body")}
        </InlineNotice>
      )}
      {!dm.declared && dm.granted && (
        <InlineNotice
          tone="warn"
          title={t("direct_messages.not_declared_title")}
        >
          {t("direct_messages.not_declared_body")}
        </InlineNotice>
      )}
      <Row gap={12}>
        <Switch
          checked={draft.enabled}
          disabled={disabled || (!dm.declared && !draft.enabled)}
          onChange={(enabled) => set({ enabled })}
          label={t("direct_messages.enable")}
        />
        {dm.granted && dm.granted_at ? (
          <Status tone="ok">
            {t("direct_messages.granted_by", {
              by: dm.granted_by ?? "",
              at: shortDateTime(dm.granted_at, format),
            })}
          </Status>
        ) : (
          <Hint>{t("grant.not_granted")}</Hint>
        )}
      </Row>
      {draft.enabled && (
        <Stack gap={16}>
          <Field label={t("direct_messages.channels")}>
            <Row gap={16}>
              {declared.map((type) => (
                <Checkbox
                  key={type}
                  label={channelName(type)}
                  checked={draft.channelTypes.includes(type)}
                  disabled={disabled}
                  onChange={(event) =>
                    set({
                      channelTypes: event.target.checked
                        ? [...draft.channelTypes, type]
                        : draft.channelTypes.filter((entry) => entry !== type),
                    })
                  }
                />
              ))}
            </Row>
          </Field>
          <Field
            label={t("direct_messages.agents")}
            hint={t("direct_messages.agents_hint")}
            error={problem("too_many_agents")}
          >
            {agentSlugs.length === 0 ? (
              <Hint>{t("direct_messages.agents_none")}</Hint>
            ) : (
              <Row gap={16}>
                {agentSlugs.map((slug) => (
                  <Checkbox
                    key={slug}
                    label={agentName(slug)}
                    checked={draft.agents.includes(slug)}
                    disabled={disabled}
                    onChange={(event) =>
                      set({
                        agents: event.target.checked
                          ? [...draft.agents, slug]
                          : draft.agents.filter((entry) => entry !== slug),
                      })
                    }
                  />
                ))}
              </Row>
            )}
          </Field>
          <Recipients draft={draft} disabled={disabled} onChange={set} />
          <div className="grid grid-cols-3 items-start gap-12 max-md:grid-cols-1">
            <Field
              label={t("direct_messages.per_recipient")}
              hint={t("direct_messages.per_recipient_hint")}
            >
              <Select
                value={String(draft.dailyLimitPerRecipient)}
                disabled={disabled}
                onChange={(value) =>
                  set({ dailyLimitPerRecipient: Number(value) })
                }
                options={Array.from(
                  { length: DAILY_LIMIT_PER_RECIPIENT_MAX },
                  (_, index) => ({
                    value: String(index + 1),
                    label: String(index + 1),
                  }),
                )}
              />
            </Field>
            <Field
              label={t("direct_messages.total")}
              required={draft.mode === "directory"}
              hint={t("direct_messages.total_hint")}
              error={problem("total_required", "total_range")}
            >
              <TextInput
                inputMode="numeric"
                value={
                  draft.dailyLimitTotal === null ||
                  Number.isNaN(draft.dailyLimitTotal)
                    ? ""
                    : String(draft.dailyLimitTotal)
                }
                invalid={Boolean(problem("total_required", "total_range"))}
                disabled={disabled}
                onChange={(event) =>
                  set({ dailyLimitTotal: numberOrNull(event.target.value) })
                }
              />
            </Field>
            <Field
              label={t("direct_messages.rate")}
              hint={t("direct_messages.rate_hint")}
              error={problem("rate_range")}
            >
              <TextInput
                inputMode="numeric"
                value={
                  Number.isNaN(draft.ratePerMinute)
                    ? ""
                    : String(draft.ratePerMinute)
                }
                invalid={Boolean(problem("rate_range"))}
                disabled={disabled}
                onChange={(event) =>
                  set({
                    ratePerMinute:
                      numberOrNull(event.target.value) ?? Number.NaN,
                  })
                }
              />
            </Field>
          </div>
          <Field
            label={t("direct_messages.window")}
            hint={t("direct_messages.window_hint")}
            error={problem("weekdays_empty", "window_order", "window_format")}
          >
            <Stack gap={10}>
              <Row gap={12}>
                {WEEKDAYS.map((day) => (
                  <Checkbox
                    key={day}
                    label={t(`direct_messages.weekday_short_${day}`)}
                    checked={draft.window.weekdays.includes(day)}
                    disabled={disabled}
                    onChange={(event) =>
                      setWindow({
                        weekdays: toggledWeekday(
                          draft.window.weekdays,
                          day,
                          event.target.checked,
                        ),
                      })
                    }
                  />
                ))}
              </Row>
              <div className="grid grid-cols-[120px_120px_minmax(0,1fr)] items-start gap-12 max-md:grid-cols-1">
                <TextInput
                  type="time"
                  aria-label={t("direct_messages.from")}
                  value={draft.window.from}
                  disabled={disabled}
                  onChange={(event) => setWindow({ from: event.target.value })}
                />
                <TextInput
                  type="time"
                  aria-label={t("direct_messages.until")}
                  value={draft.window.until}
                  disabled={disabled}
                  onChange={(event) => setWindow({ until: event.target.value })}
                />
                <Select
                  searchable
                  aria-label={t("direct_messages.zone")}
                  value={draft.window.timezone}
                  disabled={disabled}
                  onChange={(timezone) => setWindow({ timezone })}
                  options={zoneChoices(draft.window.timezone).map((zone) => ({
                    value: zone,
                    label: zone,
                    mono: true,
                  }))}
                />
              </div>
            </Stack>
          </Field>
          {gaps.length === 0 && <Effect draft={draft} agentName={agentName} />}
          {gaps.length > 0 && (
            <Hint>
              {t("direct_messages.reaches_nobody", {
                gaps: format.list(
                  gaps.map((gap) => t(`direct_messages.gap_${gap}`)),
                ),
              })}
            </Hint>
          )}
        </Stack>
      )}
      {!draft.enabled && dm.granted && (
        <Hint>{t("direct_messages.revoke_hint")}</Hint>
      )}
    </Stack>
  );
}
