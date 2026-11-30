"use client";

import { useTranslations } from "next-intl";
import { type ReactElement, useCallback, useRef, useState } from "react";

import { ConfirmDialog, Hint, Stack } from "@/components/ui";

import {
  type BroadReachRefusal,
  broadReachRefusalOf,
} from "./broad-reach-refusal";

type Pending = {
  refusal: BroadReachRefusal;
  agentName: string;
  answer: (confirmed: boolean) => void;
};

export type BroadReachGuard = <T>(
  agentName: string,
  write: (confirm: boolean) => Promise<T>,
) => Promise<T | undefined>;

/**
 * #2054, spec 2042 §5.7: a write that gives an agent every connected system
 * needs the operator's explicit confirmation. The kernel refuses it with
 * `broad_reach_confirmation_required`; `guard` turns that refusal into a
 * level-2 confirmation and repeats the write with `confirm = true`.
 *
 * `guard(agentName, write)` runs `write(false)`. On the refusal it asks and
 * resolves with `write(true)`, or with `undefined` when the operator
 * declined. Every other error is rethrown unchanged. Render `dialog` once.
 */
export function useBroadReachConfirm(): {
  guard: BroadReachGuard;
  dialog: ReactElement;
} {
  const t = useTranslations("agent_reach");
  const [pending, setPending] = useState<Pending | null>(null);
  const pendingRef = useRef<Pending | null>(null);

  const guard = useCallback<BroadReachGuard>(async (agentName, write) => {
    const first = await write(false)
      .then((value) => ({ ok: true as const, value }))
      .catch((cause: unknown) => ({ ok: false as const, cause }));
    if (first.ok) return first.value;
    const refusal = broadReachRefusalOf(first.cause);
    if (!refusal) throw first.cause;
    const confirmed = await new Promise<boolean>((resolve) => {
      const next = {
        refusal,
        agentName: agentName || refusal.slug,
        answer: resolve,
      };
      pendingRef.current = next;
      setPending(next);
    });
    return confirmed ? write(true) : undefined;
  }, []);

  const settle = (confirmed: boolean) => {
    const current = pendingRef.current;
    pendingRef.current = null;
    setPending(null);
    current?.answer(confirmed);
  };

  const kind =
    pending?.refusal.change === "default_agent" ? "default" : "grant";
  const values = {
    agent: pending?.agentName ?? "",
    count: pending?.refusal.connectedSystems ?? 0,
  };

  const dialog = (
    <ConfirmDialog
      open={pending !== null}
      level={2}
      tone="warn"
      width={520}
      title={t(`confirm.${kind}_title`, values)}
      confirmLabel={t(`confirm.${kind}_yes`)}
      confirmVariant="primary"
      acknowledgeLabel={t("confirm.acknowledge")}
      onConfirm={() => settle(true)}
      onCancel={() => settle(false)}
      onClose={() => settle(false)}
    >
      <Stack gap={8}>
        <span className="text-14 leading-[1.5] text-text">
          {t(`confirm.${kind}_body`, values)}
        </span>
        {pending && pending.refusal.systems.length > 0 && (
          <Hint>
            {t("confirm.systems", {
              systems: pending.refusal.systems.join(", "),
            })}
          </Hint>
        )}
      </Stack>
    </ConfirmDialog>
  );

  return { guard, dialog };
}
