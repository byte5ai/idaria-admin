"use client";

import { useTranslations } from "next-intl";

import { Skeleton, Stack } from "@/components/ui";
import { fetchChatRoutines } from "@/lib/core/chat-sessions";
import { useResource } from "@/lib/use-resource";

const BODY = "text-14 leading-[1.5] text-text";

/** #1757 — the routines that deliver into a chat; `null` = could not be checked. */
function useChatRoutines(sessionId: string) {
  return useResource(() => fetchChatRoutines(sessionId), [sessionId]);
}

function routineNames(routines: readonly { name: string }[]): string {
  return routines.map((routine) => routine.name).join(", ");
}

/**
 * Deleting a chat pauses the routines that deliver into it
 * (`GET /chat/sessions/:id/routines`), so the question names them first.
 */
export function DeleteSessionBody({
  sessionId,
  body,
}: {
  sessionId: string;
  /** What is lost besides the routines. */
  body: string;
}) {
  const t = useTranslations("workbench");
  const routines = useChatRoutines(sessionId);
  if (routines.loading && routines.data === undefined) {
    return (
      <Stack gap={8}>
        <span className={BODY}>{body}</span>
        <Skeleton height={12} width="60%" />
      </Stack>
    );
  }
  const list = routines.data ?? null;
  return (
    <Stack gap={8}>
      <span className={BODY}>{body}</span>
      {list === null ? (
        <span className={BODY}>{t("routines.delete_unknown")}</span>
      ) : (
        list.length > 0 && (
          <span className={BODY}>
            {t("routines.delete_paused", {
              count: list.length,
              names: routineNames(list),
            })}
          </span>
        )
      )}
    </Stack>
  );
}

/**
 * A reset clears the history but leaves the routines running: they keep
 * delivering into the emptied chat.
 */
export function ResetSessionBody({
  sessionId,
  body,
}: {
  sessionId: string;
  body: string;
}) {
  const t = useTranslations("workbench");
  const routines = useChatRoutines(sessionId);
  const list = routines.data ?? null;
  return (
    <Stack gap={8}>
      <span className={BODY}>{body}</span>
      {routines.loading && routines.data === undefined && (
        <Skeleton height={12} width="60%" />
      )}
      {!routines.loading && list === null && (
        <span className={BODY}>{t("routines.reset_unknown")}</span>
      )}
      {list !== null && list.length > 0 && (
        <span className={BODY}>
          {t("routines.reset_continue", {
            count: list.length,
            names: routineNames(list),
          })}
        </span>
      )}
    </Stack>
  );
}
