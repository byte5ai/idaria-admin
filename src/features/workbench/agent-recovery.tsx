"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  ConfirmAction,
  ErrorBlock,
  InlineNotice,
  Stack,
} from "@/components/ui";

import { rebindSession } from "./chat-api";

export function NoOrchestrator() {
  const t = useTranslations("workbench");
  return (
    <InlineNotice
      tone="warn"
      title={t("recovery.none_title")}
      actions={
        <Button size={32} href="/system/llm">
          {t("recovery.open_llm")}
        </Button>
      }
    >
      {t("recovery.none_body")}
    </InlineNotice>
  );
}

/** The pinned orchestrator is gone: bind to the default or drop the chat. */
export function AgentRecovery({
  sessionId,
  slug,
  onRecovered,
  onDelete,
}: {
  sessionId: string;
  slug: string;
  onRecovered: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("workbench");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(undefined);

  const rebind = async () => {
    setBusy(true);
    setError(undefined);
    await rebindSession(sessionId)
      .then(() => {
        onRecovered();
        return undefined;
      })
      .catch((cause: unknown) => setError(cause));
    setBusy(false);
  };

  return (
    <Stack gap={8}>
      <InlineNotice
        tone="warn"
        title={t("recovery.unavailable_title")}
        actions={
          <>
            <Button size={32} loading={busy} onClick={() => void rebind()}>
              {t("recovery.rebind")}
            </Button>
            <ConfirmAction
              level={1}
              tone="down"
              title={t("session.delete_title")}
              confirmLabel={t("session.delete")}
              onConfirm={async () => onDelete()}
              trigger={({ start }) => (
                <Button size={32} variant="danger" onClick={start}>
                  {t("session.delete")}
                </Button>
              )}
            >
              <span className="text-14 leading-[1.5] text-text">
                {t("recovery.delete_body")}
              </span>
            </ConfirmAction>
          </>
        }
      >
        {t.rich("recovery.unavailable_body", {
          slug: () => <Code size={13}>{slug}</Code>,
        })}
      </InlineNotice>
      {Boolean(error) && <ErrorBlock error={error} />}
    </Stack>
  );
}
