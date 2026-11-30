"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  ErrorBlock,
  Field,
  Hint,
  InlineNotice,
  Pane,
  Row,
  Segmented,
  Skeleton,
  Stack,
  Status,
} from "@/components/ui";
import {
  type AgentNode,
  getAgentGraph,
  type ModelRoutingMode,
  patchModelRouting,
} from "@/lib/core/agent-builder";
import { listBuilderModels } from "@/lib/core/api";
import type { BuilderModelInfo } from "@/lib/core/builder-types";
import { useResource } from "@/lib/use-resource";

import {
  platformDefaultModelOf,
  policyOverridesRouting,
  routingBlocker,
  routingConfigOf,
  routingDirty,
  type RoutingDraft,
  routingDraftOf,
} from "./model-routing-logic";
import { ModelSelect } from "./model-select";
import { useReportUnsaved } from "./unsaved-guard";
import { useAgentErrorText } from "./use-agent-error-text";

const MODES: readonly ModelRoutingMode[] = ["single", "triage"];

function Form({
  slug,
  agent,
  models,
  onSaved,
}: {
  slug: string;
  agent: AgentNode;
  models: readonly BuilderModelInfo[];
  onSaved: () => Promise<void>;
}) {
  const t = useTranslations("agent_detail");
  const errorText = useAgentErrorText();
  const saved = routingDraftOf(agent.modelRouting);
  const [draft, setDraft] = useState<RoutingDraft>(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dirty = routingDirty(draft, saved);
  const blocker = routingBlocker(draft);
  useReportUnsaved("model-routing", dirty);

  const platformDefault = platformDefaultModelOf(agent);
  const mainDefault = platformDefault
    ? t("routing.platform_default", { model: platformDefault })
    : t("routing.model_default");

  async function save() {
    setBusy(true);
    setError(null);
    await patchModelRouting(slug, routingConfigOf(draft))
      .then(() => onSaved())
      .catch((cause: unknown) => setError(errorText(cause)));
    setBusy(false);
  }

  const field = (key: "main" | "triage" | "simple", fallback: string) => (
    <Field
      label={t(`routing.${key}`)}
      hint={t(`routing.${key}_hint`)}
      error={
        key === "main" && blocker !== null
          ? t(`routing.blocked.${blocker}`)
          : undefined
      }
    >
      <ModelSelect
        label={t(`routing.${key}`)}
        value={draft[key]}
        models={models}
        defaultLabel={fallback}
        disabled={busy}
        onChange={(next) => setDraft({ ...draft, [key]: next })}
      />
    </Field>
  );

  return (
    <Stack gap={16}>
      {policyOverridesRouting(agent) && (
        <InlineNotice tone="info" title={t("routing.policy_wins")} />
      )}
      <Field
        label={t("routing.mode")}
        hint={t(`routing.mode_hint.${draft.mode}`)}
      >
        <div>
          <Segmented
            aria-label={t("routing.mode")}
            value={draft.mode}
            options={MODES.map((mode) => ({
              value: mode,
              label: t(`routing.modes.${mode}`),
              disabled: busy,
            }))}
            onChange={(mode) => setDraft({ ...draft, mode })}
          />
        </div>
      </Field>
      <div className="grid grid-cols-1 items-start gap-16 min-[1200px]:grid-cols-3">
        {field("main", mainDefault)}
        {draft.mode === "triage" &&
          field("triage", t("routing.triage_default"))}
        {draft.mode === "triage" &&
          field("simple", t("routing.simple_default"))}
      </div>
      {error && <ErrorBlock what={error} />}
      <Row>
        <Button
          variant="primary"
          disabled={!dirty || blocker !== null}
          loading={busy}
          onClick={() => void save()}
        >
          {t("routing.save")}
        </Button>
        {dirty ? (
          <Status tone="warn">{t("status.unsaved")}</Status>
        ) : (
          <Hint>{t("status.no_changes")}</Hint>
        )}
      </Row>
    </Stack>
  );
}

/**
 * The Agent Builder's routing (`PATCH …/model-routing`): one model, or a
 * triage model that sends simple turns to a cheaper one. An explicit model
 * policy primary outranks the main model (`resolveAgentRunModel`).
 */
export function ModelRoutingPane({ slug }: { slug: string }) {
  const t = useTranslations("agent_detail");
  const errorText = useAgentErrorText();
  const graph = useResource(() => getAgentGraph(slug), [slug]);
  const models = useResource(() => listBuilderModels(), []);

  let body;
  if (graph.error !== undefined && !graph.data) {
    body = (
      <ErrorBlock
        what={errorText(graph.error)}
        error={graph.error}
        onRetry={() => void graph.reload()}
      />
    );
  } else if (!graph.data || models.loading) {
    body = <Skeleton height={180} />;
  } else {
    const agent = graph.data.agent;
    body = (
      <Stack gap={16}>
        {models.error !== undefined && (
          <InlineNotice tone="warn" title={t("routing.catalog_unavailable")} />
        )}
        {agent.effectiveModel && (
          <Hint>{t("routing.effective", { model: agent.effectiveModel })}</Hint>
        )}
        <Form
          key={JSON.stringify(agent.modelRouting)}
          slug={slug}
          agent={agent}
          models={models.data?.models ?? []}
          onSaved={graph.reload}
        />
      </Stack>
    );
  }

  return (
    <Pane
      title={t("routing.title")}
      description={t("routing.hint")}
      pad={20}
      gap={16}
    >
      {body}
    </Pane>
  );
}
