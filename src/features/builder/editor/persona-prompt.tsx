"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import {
  CopyButton,
  Hint,
  Pre,
  Skeleton,
  Stack,
  Status,
  type StatusTone,
  TextLink,
} from "@/components/ui";
import {
  type BuilderPreviewPrompt,
  fetchBuilderPreviewPrompt,
} from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { useWorkspace } from "../workspace-context";
import { Disclosure, errorText } from "./shared";

const REFRESH_DELAY_MS = 500;

function tokenLevel(tokens: number): { level: string; tone: StatusTone } {
  if (tokens < 2000) return { level: "good", tone: "ok" };
  if (tokens < 3500) return { level: "medium", tone: "warn" };
  if (tokens < 5000) return { level: "high", tone: "warn" };
  return { level: "critical", tone: "down" };
}

function Sections({ data }: { data: BuilderPreviewPrompt }) {
  const t = useTranslations("builder.editor");
  return data.sections.map((section, index) => (
    <Stack key={`${section.kind}-${index}`} gap={6}>
      <Hint>{t(`prompt.section_${section.kind}`)}</Hint>
      <Pre className="max-h-200 overflow-y-auto">{section.content}</Pre>
    </Stack>
  ));
}

export function PersonaPrompt() {
  const t = useTranslations("builder.editor");
  const { draft, specRevision } = useWorkspace();
  const prompt = useResource(
    () => fetchBuilderPreviewPrompt(draft.id),
    [draft.id],
  );
  const { reload } = prompt;
  const seen = useRef(specRevision);

  useEffect(() => {
    if (seen.current === specRevision) return;
    seen.current = specRevision;
    const handle = window.setTimeout(() => void reload(), REFRESH_DELAY_MS);
    return () => window.clearTimeout(handle);
  }, [reload, specRevision]);

  const data = prompt.data;
  const health = data ? tokenLevel(data.tokens) : null;

  return (
    <Disclosure
      defaultOpen
      label={t("prompt.title")}
      aside={
        <span className="flex flex-wrap items-center gap-12">
          {data && health && (
            <Status tone={health.tone}>
              {t("prompt.tokens", {
                count: data.tokens,
                level: t(`prompt.level_${health.level}`),
              })}
            </Status>
          )}
          <TextLink
            icon="refresh"
            disabled={prompt.loading}
            onClick={() => void reload()}
          >
            {t("button.refresh")}
          </TextLink>
          {data && <CopyButton size={32} value={data.systemPrompt} />}
        </span>
      }
    >
      <Stack>
        {prompt.error !== undefined && (
          <span role="alert" className="text-13 text-status-danger">
            {errorText(prompt.error)}
          </span>
        )}
        {!data && prompt.loading && <Skeleton height={80} />}
        {data && <Sections data={data} />}
      </Stack>
    </Disclosure>
  );
}
