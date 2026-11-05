"use client";

import { useTranslations } from "next-intl";

import { Status, type StatusTone } from "@/components/ui";
import type { ConductorRun } from "@/lib/core/api";

export type RunStatusValue = ConductorRun["status"];

const TONE: Record<RunStatusValue, StatusTone> = {
  running: "neutral",
  waiting: "neutral",
  completed: "ok",
  failed: "down",
  cancelled: "rest",
};

export function isActiveRun(status: string): boolean {
  return status === "running" || status === "waiting";
}

export function RunStatus({
  status,
  size,
}: {
  status: RunStatusValue;
  size?: 12 | 13 | 15;
}) {
  const t = useTranslations("workflows");
  return (
    <Status tone={TONE[status] ?? "neutral"} size={size}>
      {t(`run.status_${status}`)}
    </Status>
  );
}

/** A step's actor is free-form JSON such as `{kind:'agent', ref:'fallback'}`. */
export function actorLabel(actor: unknown): string {
  if (actor && typeof actor === "object" && !Array.isArray(actor)) {
    const object = actor as Record<string, unknown>;
    const kind = typeof object["kind"] === "string" ? object["kind"] : null;
    const ref =
      (typeof object["ref"] === "string" && object["ref"]) ||
      (typeof object["resolvedUserId"] === "string" &&
        object["resolvedUserId"]) ||
      null;
    if (kind === "agent" && ref) return ref;
    if (kind) return ref ? `${kind}:${ref}` : kind;
  }
  return actor === null || actor === undefined ? "–" : JSON.stringify(actor);
}

/** Last run in a table cell: status above, time below. */
export function shortRunId(id: string): string {
  return id.length > 8 ? id.slice(0, 8) : id;
}
