"use client";

import { useTranslations } from "next-intl";
import { type ReactElement, useCallback, useRef, useState } from "react";

import { ConfirmDialog, Hint, Stack } from "@/components/ui";
import { listAgentPluginCatalog, listOperatorAgents } from "@/lib/core/agents";

import {
  type BroadReachRefusal,
  broadReachRefusalOf,
  grantLabel,
  isTeamReach,
} from "./broad-reach-refusal";

/** What the dialog calls agents and grants; empty until it could be read. */
type Labels = {
  agents: ReadonlyMap<string, string>;
  plugins: ReadonlyMap<string, string>;
};

const NO_LABELS: Labels = { agents: new Map(), plugins: new Map() };

/**
 * The names behind the slugs and plugin ids of a team refusal. A read that
 * fails leaves the map empty: the dialog then shows the slug or the id.
 */
async function readLabels(): Promise<Labels> {
  const [agents, plugins] = await Promise.all([
    listOperatorAgents()
      .then((list) => list.agents.map((a) => [a.slug, a.name] as const))
      .catch(() => []),
    listAgentPluginCatalog()
      .then((list) => list.items.map((p) => [p.id, p.name] as const))
      .catch(() => []),
  ]);
  return { agents: new Map(agents), plugins: new Map(plugins) };
}

type Pending = {
  refusal: BroadReachRefusal;
  labels: Labels;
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
 * The same confirmation covers a team (ADR 0384 in the core): where everyone
 * may use a lead, everyone gets what its members deliver with their own
 * rights. The dialog then names the members and the systems.
 *
 * `guard(agentName, write)` runs `write(false)`. On the refusal it asks and
 * resolves with `write(true)`, or with `undefined` when the operator
 * declined. Every other error is rethrown unchanged. Render `dialog` once.
 */
export function useBroadReachConfirm(
  /**
   * The name of an agent the kernel names by slug, where the caller knows
   * it. Otherwise the dialog reads the agents itself; the slug is the last
   * resort.
   */
  knownName?: (slug: string) => string | undefined,
): {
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
    // A team refusal names agents by slug and grants by id: read their
    // names before asking, so the question is in the operator's words.
    const labels = isTeamReach(refusal) ? await readLabels() : NO_LABELS;
    const confirmed = await new Promise<boolean>((resolve) => {
      const next = {
        refusal,
        labels,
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

  const refusal = pending?.refusal;
  const labels = pending?.labels ?? NO_LABELS;
  const nameOf = (slug: string): string =>
    knownName?.(slug) ?? labels.agents.get(slug) ?? slug;
  const team = refusal !== undefined && isTeamReach(refusal);
  const kind = team
    ? (refusal?.change ?? "grant")
    : refusal?.change === "default_agent"
      ? "default"
      : "grant";
  const values = {
    // A caller without the agent's name hands in its slug.
    agent: pending ? nameOf(pending.agentName) : "",
    count: refusal?.connectedSystems ?? 0,
    leads: (refusal?.leads ?? []).map(nameOf).join(", "),
    members: (refusal?.exposed ?? [])
      .map((entry) => nameOf(entry.member))
      .join(", "),
  };

  const dialog = (
    <ConfirmDialog
      open={pending !== null}
      level={2}
      tone="warn"
      width={520}
      title={t(`confirm.${kind}_title`, values)}
      confirmLabel={t(team ? "confirm.team_yes" : `confirm.${kind}_yes`)}
      confirmVariant="primary"
      acknowledgeLabel={t(
        team ? "confirm.team_acknowledge" : "confirm.acknowledge",
        values,
      )}
      onConfirm={() => settle(true)}
      onCancel={() => settle(false)}
      onClose={() => settle(false)}
    >
      <Stack gap={8}>
        <span className="text-14 leading-[1.5] text-text">
          {t(`confirm.${kind}_body`, values)}
        </span>
        {team && refusal && (
          // What exactly everyone would reach, member by member.
          <ul className="m-0 flex list-none flex-col gap-4 p-0">
            {refusal.exposed.map((entry) => (
              <li key={entry.member} className="text-13 text-text">
                {t("confirm.team_exposed", {
                  member: nameOf(entry.member),
                  what: (entry.systems.length > 0
                    ? entry.systems
                    : entry.grants.map((grant) =>
                        grantLabel(grant, labels.plugins),
                      )
                  ).join(", "),
                })}
              </li>
            ))}
          </ul>
        )}
        {team && <Hint>{t("confirm.team_hint", values)}</Hint>}
        {!team && pending && pending.refusal.systems.length > 0 && (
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
