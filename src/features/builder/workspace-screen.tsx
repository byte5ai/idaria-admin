"use client";

import { notFound } from "next/navigation";
import { useTranslations } from "next-intl";

import { ErrorBlock, Mono, Skeleton, Stack, TextLink } from "@/components/ui";
import { ApiError, getBuilderDraft } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { WorkspaceShell } from "./workspace-shell";

export function WorkspaceScreen({ draftId }: { draftId: string }) {
  const t = useTranslations("builder");
  const { data, error, loading, reload } = useResource(
    () => getBuilderDraft(draftId),
    [draftId],
  );

  if (error instanceof ApiError && error.status === 404) notFound();

  if (data) {
    return <WorkspaceShell key={draftId} initialDraft={data.draft} />;
  }
  if (loading) {
    return (
      <div className="flex flex-col gap-24">
        <Skeleton height={32} width="40%" />
        <Skeleton height={92} />
        <Skeleton height={640} />
      </div>
    );
  }
  return (
    <Stack gap={16}>
      <ErrorBlock
        title={t("error.workspace_failed")}
        error={error}
        onRetry={() => void reload()}
        what={
          <>
            {t("error.workspace_failed_detail")}{" "}
            <Mono size={13} color="text">
              {draftId}
            </Mono>
          </>
        }
      />
      <TextLink href="/capabilities/builder" icon="arrow-right">
        {t("button.back_to_list")}
      </TextLink>
    </Stack>
  );
}
