"use client";

import { useFormatter, useTranslations } from "next-intl";

import { Code, Hint, Row, Skeleton, Stack, Status } from "@/components/ui";
import { listPublishedVersions } from "@/lib/core/admin-publish";
import { useResource } from "@/lib/use-resource";

import { CodedError } from "../../shared/coded-error";
import { shortDateTime } from "../../shared/date-text";
import { shortHash } from "./app-text";

/** The immutable version log of one app, newest first. */
export function VersionList({ appId }: { appId: string }) {
  const t = useTranslations("published_apps");
  const format = useFormatter();
  const resource = useResource(() => listPublishedVersions(appId), [appId]);
  const data = resource.data;

  if (resource.error != null && !data) {
    return (
      <CodedError
        title={t("error.versions")}
        error={resource.error}
        codes={{ "publish_admin.not_found": t("versions.not_found") }}
        onRetry={() => void resource.reload()}
      />
    );
  }
  if (!data) return <Skeleton height={80} />;

  return (
    <Stack gap={12}>
      {data.versions.map((version) => (
        <div key={version.version} className="flex min-w-0 flex-col gap-3">
          <Row gap={10}>
            <span className="text-14 font-medium text-ink">
              {t("versions.label", { version: version.version })}
            </span>
            <span className="text-14 text-text">{version.name}</span>
            {version.current && <Status tone="ok">{t("versions.live")}</Status>}
          </Row>
          <Hint>
            {t("versions.meta", {
              date: shortDateTime(version.created_at, format),
            })}
            {" · "}
            <Code size={12} color="meta">
              {version.entrypoint}
            </Code>
          </Hint>
          <Hint>
            {t("versions.source")}{" "}
            <Code size={12} color="meta">
              {version.source_scope_key}
            </Code>
            {" · "}
            {t("versions.hash")}{" "}
            <Code size={12} color="meta">
              {shortHash(version.dir_hash)}
            </Code>
          </Hint>
        </div>
      ))}
    </Stack>
  );
}
