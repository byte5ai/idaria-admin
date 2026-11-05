"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import type { HealthSnapshot } from "@/app/bot-health/route";
import {
  Code,
  ErrorBlock,
  Fact,
  FactGrid,
  Hint,
  InlineNotice,
  Page,
  PageHeader,
  Pane,
  Skeleton,
  SkeletonLines,
  Stack,
  Status,
  type StatusTone,
  useNow,
} from "@/components/ui";
import {
  getVaultStatus,
  type VaultBackupStatus,
  type VaultStatusResponse,
} from "@/lib/core/api";
import {
  type DatabaseCheck,
  databaseCheckOf,
  platformNotice,
} from "@/lib/core/platform-health";
import { isDatabaseUnavailable } from "@/lib/core/runtime-readiness";
import { type Resource, useResource } from "@/lib/use-resource";

import { getHealthSnapshot } from "./api";
import { useBytes, useDayTime } from "./format";

type Key = VaultStatusResponse["vault"]["master_key_source"] | undefined;

function databaseTone(check: DatabaseCheck | null): StatusTone {
  if (check === "ok") return "ok";
  if (check === "unreachable") return "down";
  if (check === "unknown") return "warn";
  return "neutral";
}

/** Names of environment variables stay recognisable inside the sentence. */
function WarningText({ text }: { text: string }) {
  return text.split(/\b([A-Z][A-Z0-9_]{3,})\b/).map((part, index) =>
    index % 2 === 1 ? (
      <Code key={index} color="text">
        {part}
      </Code>
    ) : (
      part
    ),
  );
}

function useSituation(
  snapshot: HealthSnapshot | undefined,
  vault: Resource<VaultStatusResponse>,
) {
  const t = useTranslations("system");
  const health = snapshot?.health;
  if (!health?.reachable) return undefined;

  const notice = platformNotice({
    health,
    vault: vault.data ?? null,
    databaseUnavailable: isDatabaseUnavailable(vault.error),
  });
  // The one finding that holds without the vault status.
  if (notice?.kind === "databaseUnreachable") {
    return {
      context: t("situation.middleware"),
      attention: t("situation.database_down"),
    };
  }
  if (vault.data === undefined || vault.error != null) return undefined;

  // `last_error` of a disabled backup is only the reason it is off.
  const { backup } = vault.data;
  const warnings = (health.body.kg?.warnings ?? []).length;
  return {
    context: t("situation.running"),
    attention:
      databaseCheckOf(health) === "unknown"
        ? t("situation.database_unknown")
        : backup.enabled && backup.last_error
          ? t("situation.backup_failed")
          : notice?.kind === "devMasterKey"
            ? t("situation.dev_key")
            : warnings > 0
              ? t("situation.warning", { count: warnings })
              : undefined,
  };
}

function PlatformPane({ resource }: { resource: Resource<HealthSnapshot> }) {
  const t = useTranslations("system");
  const { data, loading, reload } = resource;

  if (data === undefined) {
    return (
      <Pane title={t("platform.pane")}>
        <FactGrid columns={4}>
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} height={36} />
          ))}
        </FactGrid>
      </Pane>
    );
  }

  const { health } = data;
  if (!health.reachable) {
    return (
      <ErrorBlock
        title={t("platform.pane")}
        what={t("platform.down_title")}
        todo={t("platform.down_body")}
        onRetry={loading ? undefined : () => void reload()}
      />
    );
  }

  const database = databaseCheckOf(health);
  const dbTone = databaseTone(database);
  const { kg, version } = health.body;
  const warnings = kg?.warnings ?? [];
  const overall =
    dbTone === "down"
      ? "down"
      : dbTone === "warn" || warnings.length > 0
        ? "warn"
        : "ok";

  return (
    <Pane
      title={t("platform.pane")}
      tone={overall}
      description={t("platform.overall", {
        state: t(
          overall === "down"
            ? "platform.overall_danger"
            : overall === "warn"
              ? "platform.overall_warn"
              : "platform.overall_ok",
        ),
      })}
    >
      <Stack>
        <FactGrid columns={4}>
          <Fact label={t("platform.middleware")}>
            <Status tone="ok">
              {t("platform.reachable", { version: version ?? "—" })}
            </Status>
          </Fact>
          <Fact label={t("platform.database")}>
            <Status tone={dbTone}>
              {t(`platform.database_${database ?? "unreported"}`)}
            </Status>
            {database === "unreachable" && (
              <>
                <br />
                <Hint>{t("platform.database_fix")}</Hint>
              </>
            )}
          </Fact>
          {kg && (
            <Fact label={t("platform.embeddings")}>
              <Status tone={kg.embeddings ? "ok" : "warn"}>
                {t(kg.embeddings ? "platform.active" : "platform.off")}
              </Status>
            </Fact>
          )}
          {kg && (
            <Fact label={t("platform.recall")}>
              <Status tone={kg.semanticRecall ? "ok" : "warn"}>
                {t(kg.semanticRecall ? "platform.active" : "platform.off")}
              </Status>
            </Fact>
          )}
        </FactGrid>
        {warnings.length > 0 && (
          <InlineNotice
            tone="warn"
            title={t("platform.warnings", { count: warnings.length })}
          >
            {warnings.map((warning) => (
              <span key={warning} className="block">
                <WarningText text={warning} />
              </span>
            ))}
          </InlineNotice>
        )}
      </Stack>
    </Pane>
  );
}

function KeySource({ source, env }: { source: Key; env: string }) {
  const t = useTranslations("system");
  if (source === undefined) {
    return <Status tone="neutral">{t("vault.source_unknown")}</Status>;
  }
  if (source === "env") {
    return <Status tone="ok">{t("vault.source_env")}</Status>;
  }
  return (
    <>
      <Status tone="warn">
        {t(
          source === "dev-file-existed"
            ? "vault.source_dev_existed"
            : "vault.source_dev_created",
        )}
      </Status>
      <br />
      <Hint>
        {t.rich("vault.set_env", {
          name: env,
          code: (chunks) => <Code color="text">{chunks}</Code>,
        })}
      </Hint>
    </>
  );
}

function VaultPane({
  status,
  now,
}: {
  status: VaultStatusResponse;
  now: number | null;
}) {
  const t = useTranslations("system");
  const bytes = useBytes();
  const when = useDayTime();
  const { vault } = status;
  const fileMeta = [
    vault.size_bytes !== null ? bytes(vault.size_bytes) : null,
    vault.last_modified ? when(vault.last_modified, now) : null,
  ];

  return (
    <Pane
      title={t("vault.pane")}
      description={t(
        vault.production_ready ? "vault.ready" : "vault.not_ready",
      )}
    >
      <Stack>
        <FactGrid columns={2}>
          <Fact label={t("vault.master_key")}>
            <KeySource source={vault.master_key_source} env="VAULT_KEY" />
          </Fact>
          <Fact label={t("vault.keychain_key")}>
            <KeySource
              source={vault.keychain_key_source}
              env="CREDENTIAL_KEYCHAIN_KEY"
            />
          </Fact>
          <Fact label={t("vault.file")}>
            {vault.exists ? (
              <>
                <Code>{vault.path}</Code>
                <br />
                <Hint>
                  {t("vault.file_meta", {
                    size: fileMeta[0] ?? "—",
                    when: fileMeta[1] ?? "—",
                  })}
                </Hint>
              </>
            ) : (
              t("vault.not_written")
            )}
          </Fact>
          <Fact label={t("vault.agents")}>{vault.agent_count}</Fact>
          <Fact label={t("vault.data_dir")}>
            <Code>{vault.data_dir}</Code>
          </Fact>
        </FactGrid>
        {!vault.production_ready && <Hint>{t("vault.ready_hint")}</Hint>}
      </Stack>
    </Pane>
  );
}

function BackupFact({ label, value }: { label: ReactNode; value: ReactNode }) {
  return <Fact label={label}>{value ?? "—"}</Fact>;
}

function BackupPane({
  backup,
  now,
}: {
  backup: VaultBackupStatus;
  now: number | null;
}) {
  const t = useTranslations("system");
  const when = useDayTime();

  if (!backup.enabled) {
    return (
      <Pane title={t("backup.pane")} description={t("backup.disabled")}>
        <Hint>{backup.last_error ?? t("backup.no_reason")}</Hint>
      </Pane>
    );
  }

  const stamp = (value: string | null) => (value ? when(value, now) : null);
  const runTone: StatusTone = backup.last_error
    ? "down"
    : backup.last_success_at
      ? "ok"
      : "warn";

  return (
    <Pane title={t("backup.pane")} description={t("backup.active")}>
      <FactGrid columns={3}>
        <Fact label={t("backup.bucket")}>
          <Code>{backup.bucket}</Code>
        </Fact>
        <Fact label={t("backup.interval")}>
          {t("backup.interval_value", {
            hours: backup.interval_hours,
            retention: backup.retention,
          })}
        </Fact>
        <Fact label={t("backup.last_run")}>
          {backup.last_run_at ? (
            <Status tone={runTone}>{stamp(backup.last_run_at)}</Status>
          ) : (
            "—"
          )}
        </Fact>
        <BackupFact
          label={t("backup.next_run")}
          value={
            backup.next_run_at ? when(backup.next_run_at, now, true) : null
          }
        />
        <BackupFact label={t("backup.snapshots")} value={backup.objects_kept} />
        <BackupFact label={t("backup.last_error")} value={backup.last_error} />
        <Fact label={t("backup.prefix")}>
          <Code>{backup.prefix}</Code>
        </Fact>
        <Fact label={t("backup.last_success")}>
          {backup.last_success_at ? (
            stamp(backup.last_success_at)
          ) : (
            <Status tone="warn">{t("backup.no_success")}</Status>
          )}
        </Fact>
      </FactGrid>
    </Pane>
  );
}

export function PlatformScreen() {
  const t = useTranslations("system");
  const health = useResource(() => getHealthSnapshot());
  const vault = useResource(() => getVaultStatus());
  const now = useNow(60_000);
  const situation = useSituation(health.data, vault);

  return (
    <Page>
      <PageHeader
        title={t("platform.title")}
        situation={situation}
        description={t("platform.description")}
        breadcrumbs={[
          { label: t("crumb.system"), href: "/system/platform" },
          { label: t("crumb.platform"), href: "/system/platform" },
        ]}
      />
      <PlatformPane resource={health} />
      {vault.data ? (
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-20 max-lg:grid-cols-[minmax(0,1fr)]">
          <VaultPane status={vault.data} now={now} />
          <BackupPane backup={vault.data.backup} now={now} />
        </div>
      ) : vault.loading ? (
        <Pane title={t("vault.pane")}>
          <SkeletonLines />
        </Pane>
      ) : (
        <ErrorBlock
          title={t("vault.pane")}
          error={vault.error}
          what={t("vault.load_failed")}
          todo={
            isDatabaseUnavailable(vault.error)
              ? t("vault.load_failed_database")
              : t("vault.load_failed_next")
          }
          onRetry={() => void vault.reload()}
        />
      )}
    </Page>
  );
}
