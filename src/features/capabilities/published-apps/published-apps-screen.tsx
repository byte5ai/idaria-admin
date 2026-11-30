"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import {
  Code,
  EmptyState,
  Hint,
  IconButton,
  Page,
  PageHeader,
  Pane,
  Status,
  Table,
  TableScroll,
  TableSkeletonRows,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import {
  listPublishedApps,
  type PublishedAppDto,
} from "@/lib/core/admin-publish";
import { useResource } from "@/lib/use-resource";

import { rowProps } from "../../privacy/row-props";
import { CodedError } from "../../shared/coded-error";
import { shortDateTime } from "../../shared/date-text";
import { liveState } from "./app-text";
import { VersionList } from "./version-list";

const PUBLISHED_APPS_PATH = "/capabilities/published-apps";

function LiveCell({ app }: { app: PublishedAppDto }) {
  const t = useTranslations("published_apps");
  const live = liveState(app);
  if (live.kind === "not_live")
    return <Status tone="rest">{t("table.not_live")}</Status>;
  if (live.kind === "latest")
    return (
      <Status tone="ok">
        {t("table.live_latest", { version: live.version })}
      </Status>
    );
  return (
    <Status tone="warn">
      {t("table.live_older", { version: live.version, latest: live.latest })}
    </Status>
  );
}

function AppRow({
  app,
  open,
  onToggle,
}: {
  app: PublishedAppDto;
  open: boolean;
  onToggle: () => void;
}) {
  const t = useTranslations("published_apps");
  const format = useFormatter();
  return (
    <Tr
      selected={open}
      detail={open ? <VersionList appId={app.app_id} /> : undefined}
      {...rowProps(onToggle)}
    >
      <Td strong>
        {app.name}
        <br />
        <Code size={12} color="meta">
          {app.app_id}
        </Code>
      </Td>
      <Td>
        <LiveCell app={app} />
      </Td>
      <Td>{app.version_count}</Td>
      <Td>
        <Code color="text">{shortDateTime(app.updated_at, format)}</Code>
      </Td>
      <Td>
        <IconButton
          icon={open ? "chevron-down" : "chevron-right"}
          label={t("table.toggle")}
          aria-expanded={open}
          onClick={(event) => {
            event.stopPropagation();
            onToggle();
          }}
        />
      </Td>
    </Tr>
  );
}

export function PublishedAppsScreen() {
  const t = useTranslations("published_apps");
  const apps = useResource(() => listPublishedApps());
  const [openId, setOpenId] = useState<string | null>(null);
  const list = apps.data;

  return (
    <Page>
      <PageHeader
        title={t("page.title")}
        breadcrumbs={[
          { label: t("page.section") },
          { label: t("page.title"), href: PUBLISHED_APPS_PATH },
        ]}
        description={t("page.description")}
        {...(list
          ? {
              situation: {
                context: t("situation.count", { count: list.length }),
              },
            }
          : {})}
      />
      <Hint>{t("page.hint")}</Hint>
      {apps.error != null && !list ? (
        <CodedError
          title={t("error.list")}
          error={apps.error}
          codes={{}}
          onRetry={() => void apps.reload()}
        />
      ) : list?.length === 0 ? (
        <EmptyState message={t("empty.message")} />
      ) : (
        <Pane flush>
          <TableScroll>
            <Table rowHeight={52} className="min-w-860">
              <thead>
                <tr>
                  <Th>{t("table.app")}</Th>
                  <Th className="w-220">{t("table.live")}</Th>
                  <Th className="w-100">{t("table.versions")}</Th>
                  <Th className="w-160">{t("table.updated")}</Th>
                  <Th className="w-60" aria-label={t("table.toggle")} />
                </tr>
              </thead>
              <tbody>
                {!list && <TableSkeletonRows rows={3} columns={5} />}
                {list?.map((app) => (
                  <AppRow
                    key={app.app_id}
                    app={app}
                    open={app.app_id === openId}
                    onToggle={() =>
                      setOpenId((current) =>
                        current === app.app_id ? null : app.app_id,
                      )
                    }
                  />
                ))}
              </tbody>
            </Table>
          </TableScroll>
        </Pane>
      )}
    </Page>
  );
}
