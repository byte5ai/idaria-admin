"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";

import {
  Hint,
  InlineNotice,
  Mono,
  Stack,
  Status,
  TextLink,
} from "@/components/ui";
import {
  getAgentTeamsIdentity,
  type OperatorAgentDto,
  parseTeamsIdentityErrorCode,
} from "@/lib/core/agents";
import { loadFacilitationEngineStatus } from "@/lib/core/facilitators";
import { useHasCapability } from "@/lib/operator-capabilities-context";

import {
  channelLabel,
  engineGrantState,
  type FacilitationEngineLoad,
  facilitatorChannels,
  type FacilitatorTeamsState,
} from "./facilitator-readiness";

/** Provisioning finishes on its own; an unready row follows it. */
const READINESS_POLL_MS = 15_000;

export function useFacilitatorTeamsState(slug: string): FacilitatorTeamsState {
  // ADR 0398 — no Teams identity request without the Microsoft 365 connector.
  const teamsIdentity = useHasCapability("teamsProvisioner");
  const [state, setState] = useState<FacilitatorTeamsState>("loading");

  const check = useCallback(
    (): Promise<FacilitatorTeamsState> =>
      getAgentTeamsIdentity(slug)
        .then((status): FacilitatorTeamsState => {
          if (status.state === "installed") return "ready";
          return status.state === "failed" ? "failed" : "provisioning";
        })
        .catch((cause: unknown): FacilitatorTeamsState =>
          parseTeamsIdentityErrorCode(cause) === "teams_identity_not_found"
            ? "missing"
            : "unknown",
        ),
    [slug],
  );

  useEffect(() => {
    if (!teamsIdentity) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      const next = await check();
      if (cancelled) return;
      setState(next);
      if (next !== "ready")
        timer = setTimeout(() => void tick(), READINESS_POLL_MS);
    };
    void tick();
    return () => {
      cancelled = true;
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [check, teamsIdentity]);

  return teamsIdentity ? state : "missing";
}

/** One read of the instance's engine. A failed read is "cannot tell". */
export function useFacilitationEngine(): FacilitationEngineLoad {
  const [load, setLoad] = useState<FacilitationEngineLoad>({
    phase: "loading",
  });
  useEffect(() => {
    let cancelled = false;
    void loadFacilitationEngineStatus()
      .then((status) => {
        if (!cancelled) setLoad({ phase: "loaded", status });
      })
      .catch(() => {
        if (!cancelled) setLoad({ phase: "failed" });
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return load;
}

export function facilitatorHref(slug: string, tab?: string): string {
  const base = `/agents/all/${encodeURIComponent(slug)}`;
  return tab ? `${base}?tab=${tab}` : base;
}

/** Nothing while loading or when the engine is ready; otherwise what is wrong. */
export function FacilitationEngineNotice({
  engine,
  inUse = true,
}: {
  engine: FacilitationEngineLoad;
  /** False: nothing here needs the engine, so a missing one is no news. */
  inUse?: boolean;
}) {
  const t = useTranslations("agents_index");
  if (engine.phase === "loading") return null;
  if (engine.phase === "failed") {
    return <InlineNotice tone="warn" title={t("engine.load_failed")} />;
  }
  const { status } = engine;
  if (status.state === "ready") return null;
  if (status.state === "none") {
    if (!inUse) return null;
    return (
      <InlineNotice
        tone="warn"
        title={t("engine.none")}
        actions={
          <TextLink href="/capabilities/plugins" icon="arrow-right">
            {t("engine.open_store")}
          </TextLink>
        }
      />
    );
  }
  if (status.state === "ambiguous") {
    return (
      <InlineNotice
        tone="warn"
        title={t("engine.ambiguous", { plugins: status.pluginIds.join(", ") })}
      />
    );
  }
  return (
    <InlineNotice
      tone="warn"
      title={t(`engine.unusable.${status.reason}`, { plugin: status.pluginId })}
      actions={
        <TextLink
          href={`/capabilities/plugins/${encodeURIComponent(status.pluginId)}`}
          icon="arrow-right"
        >
          {t("engine.open_plugin")}
        </TextLink>
      }
    >
      {status.engineReason !== null && (
        // The plugin's own words are not ours to translate: label, then text.
        <Stack gap={2}>
          <Hint>{t("engine.engine_reason")}</Hint>
          <Mono size={12} color="text">
            {status.engineReason}
          </Mono>
        </Stack>
      )}
    </InlineNotice>
  );
}

/** "Ready on …" or "Not ready" with each open reason linking to its fix. */
export function FacilitatorReadiness({
  agent,
  engine,
}: {
  agent: Pick<OperatorAgentDto, "slug" | "plugins" | "own_identity_channels">;
  engine: FacilitationEngineLoad;
}) {
  const t = useTranslations("agents_index");
  const format = useFormatter();
  const teams = useFacilitatorTeamsState(agent.slug);

  if (teams === "loading" || engine.phase === "loading") {
    return <Hint>{t("readiness.checking")}</Hint>;
  }

  const engineReady =
    engine.phase === "loaded" && engine.status.state === "ready";
  const grant = engineGrantState(agent, engine);
  const identity = facilitatorChannels(agent, teams);
  const channels = format.list(identity.channels.map(channelLabel), {
    type: "conjunction",
  });

  if (identity.ready && engineReady && grant === "attached") {
    return <Status tone="ok">{t("readiness.ready_on", { channels })}</Status>;
  }

  return (
    <Stack gap={4}>
      <Status tone="warn">{t("readiness.not_ready")}</Status>
      {!identity.ready && (
        <Hint>
          {teams === "provisioning" || teams === "failed"
            ? t(`readiness.teams_${teams}`)
            : t("readiness.no_identity")}{" "}
          <TextLink href={facilitatorHref(agent.slug, "teams")}>
            {t("readiness.teams_link")}
          </TextLink>
        </Hint>
      )}
      {identity.ready && (
        <Hint>{t("readiness.identity_on", { channels })}</Hint>
      )}
      {!engineReady && <Hint>{t("readiness.engine_not_ready")}</Hint>}
      {engineReady && (grant === "missing" || grant === "disabled") && (
        <Hint>
          {t(
            grant === "disabled"
              ? "readiness.engine_disabled"
              : "readiness.engine_missing",
          )}{" "}
          <TextLink href={facilitatorHref(agent.slug, "engine")}>
            {t("readiness.engine_link")}
          </TextLink>
        </Hint>
      )}
    </Stack>
  );
}
