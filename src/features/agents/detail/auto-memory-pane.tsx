"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { ErrorBlock, Pane, Skeleton, Stack, Switch } from "@/components/ui";
import { getAgentAutoMemory, setAgentAutoMemory } from "@/lib/core/agents";
import { ApiError } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { isRevisionConflict } from "./agent-errors";
import {
  RevisionConflictNotice,
  useAgentErrorText,
} from "./use-agent-error-text";

/**
 * #2582 (ADR-0428) — may the kernel write this agent's turns into long-term
 * memory on its own (fact extraction, auto-promotion)? Applies from the next
 * turn; what is already stored stays.
 */
export function AutoMemoryPane({ slug }: { slug: string }) {
  const t = useTranslations("agent_detail");
  const errorText = useAgentErrorText();
  const memory = useResource(() => getAgentAutoMemory(slug), [slug]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);

  // The page has loaded the agent, so a 404 is a kernel without this setting.
  if (memory.error instanceof ApiError && memory.error.status === 404) {
    return null;
  }
  if (memory.error !== undefined && !memory.data) {
    return (
      <ErrorBlock
        title={t("auto_memory.title")}
        what={errorText(memory.error)}
        error={memory.error}
        onRetry={() => void memory.reload()}
      />
    );
  }
  if (!memory.data) return <Skeleton height={140} />;
  const { enabled, revision } = memory.data;

  async function toggle(next: boolean) {
    setBusy(true);
    setError(null);
    setConflict(false);
    await setAgentAutoMemory(slug, next, revision)
      .then(() => memory.reload())
      .catch((cause: unknown) => {
        setConflict(isRevisionConflict(cause));
        setError(errorText(cause));
      });
    setBusy(false);
  }

  return (
    <Pane
      title={t("auto_memory.title")}
      description={t("auto_memory.hint")}
      pad={20}
      gap={16}
    >
      <Stack>
        <Switch
          checked={enabled}
          disabled={busy}
          label={t("auto_memory.label")}
          description={t(
            enabled ? "auto_memory.on_hint" : "auto_memory.off_hint",
          )}
          onChange={(next) => void toggle(next)}
        />
        {conflict && (
          <RevisionConflictNotice
            onReload={() => {
              setConflict(false);
              setError(null);
              void memory.reload();
            }}
          />
        )}
        {error && !conflict && <ErrorBlock what={error} />}
      </Stack>
    </Pane>
  );
}
