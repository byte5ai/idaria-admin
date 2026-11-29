"use client";

import { useTranslations } from "next-intl";
import { useCallback, useSyncExternalStore } from "react";

import { InlineNotice, TextLink } from "@/components/ui";
import type { NudgeEvent } from "@/lib/core/chat-sessions";

const STORAGE_KEY = "idaria.chat.hiddenNudges";
const EMPTY: readonly string[] = [];
const listeners = new Set<() => void>();
let cache: readonly string[] | null = null;

function read(): readonly string[] {
  if (cache) return cache;
  try {
    const parsed = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY) ?? "[]",
    ) as unknown;
    cache = Array.isArray(parsed) ? (parsed as string[]) : EMPTY;
  } catch {
    cache = EMPTY;
  }
  return cache;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function hide(nudgeId: string) {
  cache = [...read(), nudgeId];
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
  } catch {
    /* no storage: stays hidden until reload */
  }
  listeners.forEach((listener) => listener());
}

/**
 * The server has no route for suggestion actions yet, so the action is not
 * offered and „nicht mehr anzeigen“ applies to this browser, and says so.
 */
export function NudgeList({ nudges }: { nudges: readonly NudgeEvent[] }) {
  const t = useTranslations("workbench");
  const hidden = useSyncExternalStore(subscribe, read, () => EMPTY);
  const onHide = useCallback((nudgeId: string) => hide(nudgeId), []);
  const visible = nudges.filter((nudge) => !hidden.includes(nudge.nudgeId));
  if (visible.length === 0) return null;
  return (
    <div className="flex flex-col gap-8">
      {visible.map((nudge) => (
        <InlineNotice
          key={`${nudge.id}:${nudge.nudgeId}`}
          tone="info"
          title={t("nudge.title")}
          actions={
            <TextLink onClick={() => onHide(nudge.nudgeId)}>
              {t("nudge.hide")}
            </TextLink>
          }
        >
          <span className="whitespace-pre-wrap">{nudge.text}</span>
        </InlineNotice>
      ))}
    </div>
  );
}
