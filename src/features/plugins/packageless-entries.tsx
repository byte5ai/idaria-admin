"use client";

import { useTranslations } from "next-intl";

import {
  Button,
  Code,
  ConfirmAction,
  InlineNotice,
  Row,
  Stack,
  Status,
} from "@/components/ui";
import { listRuntimeInstalled, uninstallPlugin } from "@/lib/core/api";
import { packagelessEntriesOf } from "@/lib/core/packageless-entries";
import { useResource } from "@/lib/use-resource";

/**
 * Installed entries whose package is gone. They are in no catalog, so they
 * have no detail page: this is the only place to remove one. Never automatic,
 * one entry per confirmed click.
 */
export function PackagelessEntries() {
  const t = useTranslations("plugins");
  const installed = useResource(() => listRuntimeInstalled(), []);

  if (installed.error !== undefined) {
    return (
      <InlineNotice
        tone="warn"
        title={t("packageless.unavailable")}
        actions={
          <Button size={32} onClick={() => void installed.reload()}>
            {t("button.retry")}
          </Button>
        }
      >
        {t("packageless.unavailable_hint")}
      </InlineNotice>
    );
  }
  const entries = packagelessEntriesOf(installed.data?.items);
  if (entries.length === 0) return null;

  return (
    <InlineNotice
      tone="warn"
      title={t("packageless.title", { count: entries.length })}
    >
      <Stack gap={10}>
        <span>{t("packageless.body")}</span>
        {entries.map((entry) => (
          <Row key={entry.id} gap={12}>
            <Code color="ink">{entry.id}</Code>
            <span className="text-13 text-meta">
              {t("packageless.version", { version: entry.version })}
            </span>
            <Status tone="warn" size={12}>
              {t("packageless.badge")}
            </Status>
            <ConfirmAction
              level={1}
              tone="warn"
              title={t("packageless.remove_title", { id: entry.id })}
              confirmLabel={t("packageless.remove")}
              onConfirm={async () => {
                await uninstallPlugin(entry.id);
                await installed.reload();
              }}
              trigger={({ start, busy }) => (
                <Button size={32} disabled={busy} onClick={start}>
                  {t("packageless.remove")}
                </Button>
              )}
            >
              {t("packageless.remove_body")}
            </ConfirmAction>
          </Row>
        ))}
        <span className="text-13 text-meta">{t("packageless.hint")}</span>
      </Stack>
    </InlineNotice>
  );
}
