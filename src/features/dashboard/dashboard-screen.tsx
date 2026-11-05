"use client";

import { useFormatter, useTranslations } from "next-intl";

import {
  Button,
  type IconName,
  Page,
  PageHeader,
  Skeleton,
} from "@/components/ui";

import { DashboardNotices } from "./dashboard-notices";
import { Onboarding } from "./onboarding";
import { useOnboardingHidden } from "./onboarding-store";
import { type HealthRow, SystemState } from "./system-state";
import { useDashboardData } from "./use-dashboard-data";
import { useHealthRows } from "./use-health-rows";

const JUMPS: readonly { key: string; href: string; icon: IconName }[] = [
  { key: "chat", href: "/workbench/chat", icon: "chat" },
  { key: "plugins", href: "/capabilities/plugins", icon: "apps-add" },
  { key: "orchestrators", href: "/agents/orchestrators", icon: "target" },
  { key: "mcp", href: "/capabilities/mcp", icon: "plug" },
  { key: "routines", href: "/flows/routines", icon: "clock" },
  { key: "approvals", href: "/flows/approvals", icon: "inbox" },
];

/** The statement is the title; the count of running areas gives its context. */
function useHeadline(rows: readonly HealthRow[]) {
  const t = useTranslations("dashboard");
  if (rows.some((row) => row.loading)) {
    // Exactly the height of the title line, so nothing moves when it arrives.
    return {
      title: (
        <span className="flex h-[1.2em] items-center">
          <Skeleton height={30} width="60%" />
        </span>
      ),
      context: null,
      pending: true,
    };
  }
  const running = rows.filter((row) => row.tone === "ok").length;
  const lead = rows.find((row) => row.headline)?.headline;
  const unknown = rows.filter(
    (row) => row.status === t("status.unknown"),
  ).length;
  if (running === rows.length) {
    return {
      title: t("headline.all_running", { total: String(rows.length) }),
      context: t("headline.all_clear"),
      pending: false,
    };
  }
  return {
    title:
      lead ??
      (unknown > 0
        ? t("headline.unknown", { count: unknown })
        : t("headline.not_set_up")),
    context: t("headline.running", {
      running: String(running),
      total: String(rows.length),
    }),
    pending: false,
  };
}

export function DashboardScreen() {
  const t = useTranslations("dashboard");
  const format = useFormatter();
  const data = useDashboardData();
  const rows = useHealthRows(data);
  const headline = useHeadline(rows);
  const [hidden, setHidden] = useOnboardingHidden();
  const loading = rows.some((row) => row.loading);

  const snapshot = data.health.data;
  const version =
    snapshot?.health.reachable === true
      ? snapshot.health.body.version
      : undefined;
  const crumbs = [
    t("hint.overview"),
    version && version !== "unknown" && t("hint.version", { version }),
    snapshot?.instanceName,
  ].filter(Boolean);

  return (
    <Page>
      <div className="flex flex-col gap-12">
        <div className="flex flex-wrap items-center justify-between gap-12">
          <span className="text-13 text-meta">{crumbs.join(" · ")}</span>
          {!loading && snapshot && (
            <span className="text-13 text-meta">
              {t("hint.checked_at", {
                time: format.dateTime(new Date(snapshot.fetchedAt), {
                  timeStyle: "short",
                }),
              })}
            </span>
          )}
        </div>
        <PageHeader
          title={headline.title}
          situation={
            headline.pending ? "pending" : { context: headline.context }
          }
        />
      </div>

      <DashboardNotices data={data} />

      {hidden ? (
        <SystemState
          rows={rows}
          actions={
            <Button variant="ghost" size={32} onClick={() => setHidden(false)}>
              {t("button.show_setup")}
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-[minmax(0,1.55fr)_minmax(320px,1fr)] items-start gap-20 max-xl:grid-cols-[minmax(0,1fr)]">
          <SystemState rows={rows} />
          <Onboarding data={data} onHide={() => setHidden(true)} />
        </div>
      )}

      <div className="flex flex-col gap-10">
        <span className="text-13 font-medium text-meta">{t("title.jump")}</span>
        <div className="flex flex-wrap gap-8">
          {JUMPS.map((jump) => (
            <Button key={jump.key} href={jump.href} icon={jump.icon}>
              {t(`jump.${jump.key}`)}
            </Button>
          ))}
        </div>
      </div>
    </Page>
  );
}
