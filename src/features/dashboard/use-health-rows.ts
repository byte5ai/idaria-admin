"use client";

import { useTranslations } from "next-intl";

import { useNow } from "@/components/ui";
import type { LastTurnOutcome, MemoryFeatureStatus } from "@/lib/core/api";
import { databaseCheckOf } from "@/lib/core/platform-health";
import { isInstalled, isReady } from "@/lib/core/plugin-counts";

import { useRelativeTime } from "../system/format";
import type { HealthRow } from "./system-state";
import type { DashboardData } from "./use-dashboard-data";

const FEATURES = ["factExtractor", "topicDetector", "scratchReaper"] as const;

const ORDER = [
  "llm",
  "mcp",
  "plugins",
  "middleware",
  "agents",
  "memory",
  "last_turn",
];

const WEIGHT: Record<HealthRow["tone"], number> = {
  down: 0,
  warn: 1,
  neutral: 2,
  ok: 3,
};

/** What needs attention comes first, otherwise the fixed order holds. */
function byAttention(a: HealthRow, b: HealthRow): number {
  return (
    WEIGHT[a.tone] - WEIGHT[b.tone] || ORDER.indexOf(a.id) - ORDER.indexOf(b.id)
  );
}

function memoryFeatureSummary(
  features: MemoryFeatureStatus,
  label: (feature: (typeof FEATURES)[number]) => string,
  reason: (feature: (typeof FEATURES)[number]) => string,
  on: (name: string) => string,
  off: (name: string, why: string) => string,
): string[] {
  return FEATURES.map((feature) =>
    features[feature] === "disabled"
      ? off(label(feature), reason(feature))
      : on(label(feature)),
  );
}

export function useHealthRows(data: DashboardData): HealthRow[] {
  const t = useTranslations("dashboard");
  const ago = useRelativeTime();
  const now = useNow(60_000);

  const unavailable = (
    id: string,
    title: string,
    href: string,
    loading: boolean,
  ): HealthRow => ({
    id,
    title,
    href,
    loading,
    tone: "neutral",
    status: t("status.unknown"),
    detail: t("status.not_loadable"),
  });

  const turn: LastTurnOutcome | null | undefined = data.lastTurn.data?.lastTurn;
  const turnFailed = turn?.status === "failed";

  const middleware = (): HealthRow => {
    const base = {
      id: "middleware",
      title: t("title.middleware"),
      href: "/system/platform",
    };
    const snapshot = data.health.data;
    if (snapshot === undefined) {
      return {
        ...base,
        loading: true,
        tone: "neutral",
        status: "",
        detail: "",
      };
    }
    const database = databaseCheckOf(snapshot.health);
    if (database === "unreachable" || data.databaseUnavailable) {
      return {
        ...base,
        tone: "down",
        status: t("status.database_down"),
        detail: t("detail.database_down"),
        headline: t("headline.database_down"),
      };
    }
    if (!snapshot.health.reachable) {
      return {
        ...base,
        tone: "down",
        status: t("status.unreachable"),
        detail: t("detail.middleware_down"),
        headline: t("headline.middleware_down"),
      };
    }
    return {
      ...base,
      tone: "ok",
      status: t("status.reachable"),
      detail: t("detail.middleware_ok", {
        version:
          snapshot.health.body.version === "unknown"
            ? "—"
            : (snapshot.health.body.version ?? "—"),
        database: t(`status.database_${database ?? "unreported"}`),
      }),
    };
  };

  const llm = (): HealthRow => {
    const title = t("title.llm");
    const href = "/system/llm";
    const source = data.providers;
    if (source.data === undefined) {
      return unavailable("llm", title, href, source.loading);
    }
    const { providers, assignments } = source.data;
    const verified = providers.filter((p) => p.status === "verified");
    const unverified = providers.filter((p) => p.status === "unverified");
    const rejected = providers.filter((p) => p.status === "invalid");
    const assignment =
      assignments.find((a) => a.installed) ?? assignments[0] ?? undefined;
    const active =
      providers.find(
        (p) => p.id === assignment?.provider && p.status === "verified",
      )?.label ?? verified[0]?.label;

    const connected = t("detail.llm_connected", { count: verified.length });
    const parts = [
      connected,
      active && t("detail.llm_active", { name: active }),
      unverified.length > 0 &&
        t("detail.llm_unverified", { count: unverified.length }),
      rejected.length > 0 &&
        t("detail.llm_rejected", {
          names: rejected.map((p) => p.label).join(", "),
        }),
    ].filter(Boolean);
    const base = { id: "llm", title, href };

    if (rejected.length > 0) {
      return {
        ...base,
        tone: "warn",
        status: t("status.key_rejected"),
        detail: parts.join(" · "),
        headline: t("headline.key_rejected", {
          name: rejected[0]?.label ?? "",
        }),
      };
    }
    if (verified.length === 0 && unverified.length === 0) {
      return {
        ...base,
        tone: "warn",
        status: t("status.no_access"),
        detail: t("detail.llm_none"),
        headline: t("headline.no_llm"),
      };
    }
    if (unverified.length > 0) {
      return {
        ...base,
        tone: "warn",
        status: t("status.unverified", { count: unverified.length }),
        detail: parts.join(" · "),
        headline: t("headline.llm_unverified"),
      };
    }
    if (turnFailed) {
      return {
        ...base,
        tone: "warn",
        status: t("status.turn_failed"),
        detail: parts.join(" · "),
      };
    }
    return {
      ...base,
      tone: "ok",
      status: t("status.connected"),
      detail: parts.join(" · "),
    };
  };

  const agentsRow = (): HealthRow => {
    const title = t("title.agents");
    const href = "/agents/all";
    const base = { id: "agents", title, href };
    const source = data.agents;
    if (source.loading && source.data === undefined) {
      return unavailable("agents", title, href, true);
    }
    if (source.data === undefined && data.runtime !== "down") {
      return unavailable("agents", title, href, false);
    }
    const agents = source.data?.agents ?? [];
    if (agents.length === 0) {
      return {
        ...base,
        tone: "warn",
        status: t("status.none_configured"),
        detail: t("detail.agents_none"),
        headline: t("headline.no_agent"),
      };
    }
    const fallback = agents.find(
      (agent) => agent.id === source.data?.default_agent_id,
    );
    return {
      ...base,
      tone: turnFailed ? "warn" : "ok",
      status: turnFailed
        ? t("status.turn_failed")
        : t("status.agents_active", { count: agents.length }),
      detail: fallback
        ? t("detail.agents_default", { slug: fallback.slug })
        : t("detail.agents_available", { count: agents.length }),
    };
  };

  const memory = (): HealthRow => {
    const title = t("title.memory");
    const href = "/system/embeddings";
    const source = data.embeddings;
    if (source.data === undefined) {
      return unavailable("memory", title, href, source.loading);
    }
    const state = source.data;
    const features = state.memoryFeatures;
    const degraded = FEATURES.some(
      (feature) =>
        features?.[feature] === "disabled" &&
        features.reasons?.[feature] === "no_llm_provider",
    );
    const summary = features
      ? memoryFeatureSummary(
          features,
          (feature) => t(`feature.${feature}`),
          (feature) => t(`reason.${features.reasons?.[feature] ?? "unknown"}`),
          (name) => t("detail.feature_on", { name }),
          (name, why) => t("detail.feature_off", { name, why }),
        )
      : [];
    const model = state.activeModel?.modelId ?? state.activeProviderId;
    // Without embeddings one sentence says what is missing; the single
    // features are on the linked page.
    const detail = (
      state.capabilityPublished
        ? [model, ...summary]
        : [t("detail.embeddings_off")]
    )
      .filter(Boolean)
      .join(" · ");
    const ok = state.capabilityPublished && !degraded;
    return {
      id: "memory",
      title,
      href,
      detail,
      tone: ok ? "ok" : "warn",
      status: state.capabilityPublished
        ? t("status.embeddings_active")
        : t("status.embeddings_off"),
      headline: ok
        ? undefined
        : t(
            state.capabilityPublished
              ? "headline.memory_degraded"
              : "headline.embeddings_off",
          ),
    };
  };

  const plugins = (): HealthRow => {
    const title = t("title.plugins");
    const href = "/capabilities/plugins";
    const source = data.plugins;
    if (source.data === undefined) {
      return unavailable("plugins", title, href, source.loading);
    }
    const installed = source.data.items.filter(isInstalled);
    const ready = installed.filter(isReady).length;
    const base = { id: "plugins", title, href };
    if (installed.length === 0) {
      return {
        ...base,
        tone: "neutral",
        status: t("status.none"),
        detail: t("detail.plugins_none"),
      };
    }
    const missing = installed.length - ready;
    const counted = t("detail.plugins_installed", { count: installed.length });
    if (missing > 0) {
      return {
        ...base,
        tone: "warn",
        status: t("status.plugins_not_ready", { count: missing }),
        detail: `${counted} · ${t("detail.plugins_ready", { ready, total: installed.length })}`,
        headline: t("headline.plugins_not_ready", { count: missing }),
      };
    }
    return {
      ...base,
      tone: "ok",
      status: t("status.ready"),
      detail: counted,
    };
  };

  const mcp = (): HealthRow => {
    const title = t("title.mcp");
    const href = "/capabilities/mcp";
    const source = data.mcp;
    if (source.data === undefined) {
      return unavailable("mcp", title, href, source.loading);
    }
    const { total, enabled, tools, needsDiscovery } = source.data;
    const base = { id: "mcp", title, href };
    if (total === 0) {
      return {
        ...base,
        tone: "neutral",
        status: t("status.none"),
        detail: t("detail.mcp_none"),
      };
    }
    const detail = t("detail.mcp_summary", { enabled, total, tools });
    if (needsDiscovery > 0) {
      return {
        ...base,
        tone: "warn",
        status: t("status.mcp_discovery", { count: needsDiscovery }),
        detail,
        headline: t("headline.mcp_discovery", { count: needsDiscovery }),
      };
    }
    if (enabled === 0) {
      return {
        ...base,
        tone: "warn",
        status: t("status.mcp_inactive"),
        detail,
        headline: t("headline.mcp_inactive"),
      };
    }
    return {
      ...base,
      tone: "ok",
      status: t("status.mcp_active", { count: enabled }),
      detail,
    };
  };

  const lastTurn = (): HealthRow => {
    const title = t("title.last_turn");
    const href = "/system/llm";
    const source = data.lastTurn;
    if (source.data === undefined) {
      return unavailable("last_turn", title, href, source.loading);
    }
    const base = { id: "last_turn", title, href };
    if (!turn) {
      return {
        ...base,
        tone: "neutral",
        status: t("status.no_turn"),
        detail: t("detail.turn_none"),
      };
    }
    if (turn.status === "ok") {
      return {
        ...base,
        tone: "ok",
        status: t("status.ok"),
        detail: ago(turn.at, now),
      };
    }
    const failed = {
      ...base,
      tone: "warn" as const,
      status: t("status.failed"),
    };
    if (turn.errorCode === "cli_incompatible") {
      return {
        ...failed,
        href: "/system/llm?tab=subscriptions",
        detail: t("detail.turn_cli_incompatible", {
          installed: turn.cliVersion ?? t("detail.version_unknown"),
          required: turn.minCliVersion ?? "",
        }),
        headline: t("headline.turn_failed"),
      };
    }
    if (turn.errorCode === "cli_timeout") {
      return {
        ...failed,
        href: "/system/llm?tab=subscriptions",
        detail: t("detail.turn_cli_timeout"),
        headline: t("headline.turn_failed"),
      };
    }
    return {
      ...failed,
      detail: t("detail.turn_failure", { message: turn.errorMessage ?? "" }),
      headline: t("headline.turn_failed"),
    };
  };

  return [
    llm(),
    mcp(),
    plugins(),
    middleware(),
    agentsRow(),
    memory(),
    lastTurn(),
  ].sort(byAttention);
}
