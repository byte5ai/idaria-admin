"use client";

import { useTranslations } from "next-intl";
import { Fragment, type ReactNode } from "react";

import {
  Code,
  ErrorBlock,
  Hint,
  Pane,
  Select,
  type SelectOption,
  Stack,
  Status,
  Switch,
  Table,
  TableScroll,
  Td,
  Th,
} from "@/components/ui";
import type { AdminProvider, ProviderAssignment } from "@/lib/core/api";

import { buildModelSelect, isClassRef } from "./llm-model-options";
import { assignmentError, isAssignmentPersisted } from "./llm-providers";

export type RowStatus = "idle" | "saving" | "saved" | "error";

function ProviderSelect({
  assignment,
  providers,
  disabled,
  onSelect,
}: {
  assignment: ProviderAssignment;
  providers: readonly AdminProvider[];
  disabled: boolean;
  onSelect: (providerId: string) => void;
}) {
  const t = useTranslations("system_llm");
  const own = providers.find((p) => p.id === assignment.provider);

  const options: SelectOption[] = providers.map((provider) => {
    const needsTools = provider.toolLess === true && assignment.requiresTools;
    const refusesCli =
      provider.toolLess === true && assignment.rejectsSubscriptionCli;
    const suffix = needsTools
      ? t("assignment.needs_tools")
      : refusesCli
        ? t("assignment.needs_key")
        : provider.status === "invalid"
          ? t("assignment.key_rejected")
          : provider.connected
            ? null
            : t("assignment.no_key");
    return {
      value: provider.id,
      label: suffix ? `${provider.label} (${suffix})` : provider.label,
      disabled: Boolean(needsTools || refusesCli),
    };
  });
  if (!own) {
    options.unshift({
      value: assignment.provider,
      label: t("assignment.provider_missing", {
        provider: assignment.provider,
      }),
      disabled: true,
    });
  }

  return (
    <Select
      aria-label={t("assignment.provider_for", { name: assignment.label })}
      className="w-190"
      value={assignment.provider}
      options={options}
      disabled={disabled}
      onChange={onSelect}
    />
  );
}

function ModelSelect({
  assignment,
  provider,
  disabled,
  onSelect,
}: {
  assignment: ProviderAssignment;
  provider: AdminProvider | undefined;
  disabled: boolean;
  onSelect: (model: string) => void;
}) {
  const t = useTranslations("system_llm");
  const models = provider?.models ?? [];
  const select = buildModelSelect({
    stored: assignment.model,
    resolvedModel: assignment.resolvedModel,
    models,
    classDefaults: provider?.classDefaults,
  });

  const options: SelectOption[] = [];
  if (select.extraOption) {
    options.push({
      value: select.extraOption.value,
      label: t("assignment.unlisted", { model: select.extraOption.label }),
    });
  }
  if (select.classOptions.length > 0) {
    options.push({
      value: "group:class",
      label: t("assignment.group_class"),
      disabled: true,
    });
    for (const option of select.classOptions) {
      const name = t(`assignment.class_${option.cls}`);
      options.push({
        value: option.value,
        label: option.unresolved
          ? t("assignment.class_no_model", { class: name })
          : option.target === undefined
            ? t("assignment.class_auto", { class: name })
            : t("assignment.class_follow", {
                class: name,
                model: option.target,
              }),
      });
    }
  }
  options.push({
    value: "group:model",
    label: t("assignment.group_model"),
    disabled: true,
  });
  options.push(...select.modelOptions);

  return (
    <Select
      aria-label={t("assignment.model_for", { name: assignment.label })}
      className="w-260"
      value={select.value || undefined}
      placeholder={t("assignment.pick_model")}
      options={options}
      disabled={disabled || models.length === 0}
      onChange={onSelect}
    />
  );
}

function RowState({
  assignment,
  provider,
  status,
}: {
  assignment: ProviderAssignment;
  provider: AdminProvider | undefined;
  status: RowStatus;
}) {
  const t = useTranslations("system_llm");
  if (status === "saving") {
    return <Status tone="neutral">{t("assignment.saving")}</Status>;
  }
  if (status === "saved") {
    return <Status tone="ok">{t("assignment.saved")}</Status>;
  }
  if (status === "error") {
    return <Status tone="down">{t("assignment.failed")}</Status>;
  }
  if (!assignment.installed) {
    return <Status tone="rest">{t("assignment.not_installed")}</Status>;
  }
  if (
    provider?.status === "invalid" ||
    (provider?.status === "no_key" && provider.requiresApiKey !== false)
  ) {
    return <Status tone="warn">{t("assignment.provider_no_key")}</Status>;
  }
  if (assignment.rejectsSubscriptionCli) {
    return <Status tone="neutral">{t("assignment.key_required")}</Status>;
  }
  return null;
}

/** One note per provider, however many plugins use it. */
function DataNotes({
  assignments,
  providers,
}: {
  assignments: readonly ProviderAssignment[];
  providers: readonly AdminProvider[];
}) {
  const t = useTranslations("system_llm");
  const seen = new Set<string>();
  const notes: ReactNode[] = [];

  for (const assignment of assignments) {
    if (seen.has(assignment.provider)) continue;
    seen.add(assignment.provider);
    const own = providers.find((p) => p.id === assignment.provider);
    const name = own?.label ?? assignment.provider;
    if (own?.requiresAvvDisclosure ?? true) {
      notes.push(
        <Hint key={`avv-${assignment.provider}`}>
          {t("assignment.avv", { provider: name })}
        </Hint>,
      );
    }
    if (own?.euHosted) {
      notes.push(
        <Hint key={`eu-${assignment.provider}`}>
          {t("assignment.eu_hosted", { provider: name })}
        </Hint>,
      );
    }
    if (own?.subscriptionNotice) {
      notes.push(
        <Status
          key={`sub-${assignment.provider}`}
          tone="warn"
          className="whitespace-normal!"
        >
          {t("assignment.subscription", { provider: name })}
        </Status>,
      );
    }
  }
  return <>{notes}</>;
}

export function LlmAssignments({
  assignments,
  providers,
  status,
  errors,
  onApply,
  onToggleRouting,
}: {
  assignments: readonly ProviderAssignment[];
  providers: readonly AdminProvider[];
  status: Record<string, RowStatus>;
  errors: Record<string, unknown>;
  onApply: (pluginId: string, provider: string, model: string) => void;
  onToggleRouting: (pluginId: string, next: boolean) => void;
}) {
  const t = useTranslations("system_llm");
  const routing = assignments.find((a) => a.modelRouting !== undefined);

  const changeProvider = (
    assignment: ProviderAssignment,
    providerId: string,
  ) => {
    if (providerId === assignment.provider) return;
    const next = providers.find((p) => p.id === providerId);
    const model = isClassRef(assignment.model)
      ? assignment.model
      : (next?.models[0]?.modelId ?? "");
    if (model) onApply(assignment.pluginId, providerId, model);
  };

  return (
    <Pane flush title={t("assignment.pane")} description={t("assignment.hint")}>
      <TableScroll>
        <Table rowHeight={52}>
          <thead>
            <tr>
              <Th>{t("assignment.plugin")}</Th>
              <Th>{t("assignment.provider")}</Th>
              <Th>{t("assignment.model")}</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {assignments.map((assignment) => {
              const own = providers.find((p) => p.id === assignment.provider);
              const error = errors[assignment.pluginId];
              const rowStatus = status[assignment.pluginId] ?? "idle";
              const disabled = !assignment.installed;
              return (
                <Fragment key={assignment.pluginId}>
                  <tr>
                    <Td strong>
                      <div className="flex flex-col gap-2">
                        <span className="text-14 font-medium text-ink">
                          {assignment.label}
                        </span>
                        <Code size={12} color="meta">
                          {assignment.pluginId}
                        </Code>
                      </div>
                    </Td>
                    <Td>
                      <ProviderSelect
                        assignment={assignment}
                        providers={providers}
                        disabled={disabled}
                        onSelect={(id) => changeProvider(assignment, id)}
                      />
                    </Td>
                    <Td>
                      <ModelSelect
                        assignment={assignment}
                        provider={own}
                        disabled={disabled}
                        onSelect={(model) => {
                          if (model === assignment.model) return;
                          onApply(
                            assignment.pluginId,
                            assignment.provider,
                            model,
                          );
                        }}
                      />
                    </Td>
                    <Td>
                      <RowState
                        assignment={assignment}
                        provider={own}
                        status={rowStatus}
                      />
                    </Td>
                  </tr>
                  {error !== undefined && (
                    <tr>
                      <Td colSpan={4}>
                        <ErrorBlock
                          error={assignmentError(error)}
                          action={
                            isAssignmentPersisted(error) &&
                            assignment.model !== null
                              ? {
                                  label: t("assignment.retry"),
                                  onClick: () =>
                                    onApply(
                                      assignment.pluginId,
                                      assignment.provider,
                                      assignment.model ?? "",
                                    ),
                                }
                              : undefined
                          }
                        />
                      </Td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </Table>
      </TableScroll>
      <Stack className="px-16 py-14">
        {routing && (
          <Switch
            checked={routing.modelRouting === "true"}
            disabled={!routing.installed || routing.provider !== "anthropic"}
            label={t("assignment.routing")}
            description={
              routing.provider === "anthropic"
                ? t("assignment.routing_hint")
                : t("assignment.routing_anthropic_only")
            }
            onChange={(next) => onToggleRouting(routing.pluginId, next)}
          />
        )}
        <DataNotes assignments={assignments} providers={providers} />
      </Stack>
    </Pane>
  );
}
