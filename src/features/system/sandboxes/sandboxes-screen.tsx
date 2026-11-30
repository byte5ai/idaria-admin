"use client";

import { useFormatter, useTranslations } from "next-intl";

import {
  Button,
  Code,
  ConfirmAction,
  EmptyState,
  Page,
  PageHeader,
  Pane,
  Skeleton,
  Table,
  TableScroll,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import {
  listSandboxes,
  type SandboxDto,
  teardownSandbox,
} from "@/lib/core/admin-sandboxes";
import { useResource } from "@/lib/use-resource";

import { CodedError } from "../../shared/coded-error";
import { shortDateTime } from "../../shared/date-text";
import { ReaperPane } from "./reaper-pane";

const SANDBOXES_PATH = "/system/sandboxes";

function SandboxRow({
  sandbox,
  onTeardown,
}: {
  sandbox: SandboxDto;
  onTeardown: () => Promise<unknown>;
}) {
  const t = useTranslations("sandboxes");
  const format = useFormatter();
  return (
    <Tr>
      <Td strong>
        <Code color="text">{sandbox.scope_key}</Code>
      </Td>
      <Td>
        <Code size={12} color="text">
          {sandbox.sandbox_ref}
        </Code>
      </Td>
      <Td>
        {[
          sandbox.persistent ? t("table.persistent") : t("table.ephemeral"),
          sandbox.egress ? t("table.egress_on") : t("table.egress_off"),
        ].join(" · ")}
      </Td>
      <Td>
        <Code color="text">{shortDateTime(sandbox.last_used_at, format)}</Code>
      </Td>
      <Td>
        <Code color="text">{shortDateTime(sandbox.created_at, format)}</Code>
      </Td>
      <Td>
        <ConfirmAction
          level={2}
          tone="down"
          title={t("teardown.title", { scope: sandbox.scope_key })}
          confirmLabel={t("teardown.confirm")}
          acknowledgeLabel={t("teardown.acknowledge")}
          onConfirm={onTeardown}
          trigger={({ start, busy }) => (
            <Button size={32} variant="danger" loading={busy} onClick={start}>
              {t("button.teardown")}
            </Button>
          )}
        >
          <span className="text-14 leading-[1.5] text-text">
            {t("teardown.text")}
          </span>
        </ConfirmAction>
      </Td>
    </Tr>
  );
}

export function SandboxesScreen() {
  const t = useTranslations("sandboxes");
  const resource = useResource(() => listSandboxes());
  const data = resource.data;

  const teardown = (scopeKey: string) =>
    teardownSandbox(scopeKey)
      .then(() => resource.reload())
      .catch(async (error: unknown) => {
        await resource.reload();
        throw error;
      });

  return (
    <Page>
      <PageHeader
        title={t("page.title")}
        breadcrumbs={[
          { label: t("page.section") },
          { label: t("page.title"), href: SANDBOXES_PATH },
        ]}
        description={t("page.description")}
        {...(data
          ? {
              situation: {
                context: t("situation.count", { count: data.sandboxes.length }),
              },
            }
          : {})}
      />
      {resource.error != null && !data ? (
        <CodedError
          title={t("error.list")}
          error={resource.error}
          codes={{ "sandbox_admin.unavailable": t("error.unavailable") }}
          onRetry={() => void resource.reload()}
        />
      ) : (
        <>
          {data ? (
            <ReaperPane
              bounds={data.reaper}
              onSwept={() => resource.reload()}
            />
          ) : (
            <Skeleton height={160} />
          )}
          {data?.sandboxes.length === 0 ? (
            <EmptyState message={t("empty.message")} hint={t("empty.hint")} />
          ) : (
            <Pane flush title={t("table.title")}>
              <TableScroll>
                <Table rowHeight={52} className="min-w-860">
                  <thead>
                    <tr>
                      <Th>{t("table.scope")}</Th>
                      <Th>{t("table.container")}</Th>
                      <Th className="w-240">{t("table.profile")}</Th>
                      <Th className="w-140">{t("table.last_used")}</Th>
                      <Th className="w-140">{t("table.created")}</Th>
                      <Th className="w-120" />
                    </tr>
                  </thead>
                  <tbody>
                    {data?.sandboxes.map((sandbox) => (
                      <SandboxRow
                        key={sandbox.scope_key}
                        sandbox={sandbox}
                        onTeardown={() => teardown(sandbox.scope_key)}
                      />
                    ))}
                  </tbody>
                </Table>
              </TableScroll>
            </Pane>
          )}
        </>
      )}
    </Page>
  );
}
