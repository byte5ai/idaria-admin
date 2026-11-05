"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  ErrorBlock,
  Fact,
  FactGrid,
  InlineNotice,
  Page,
  PageHeader,
  Pane,
  Skeleton,
  Status,
  Table,
  TableScroll,
  Td,
  TextLink,
  Th,
} from "@/components/ui";
import {
  ApiError,
  getTranscriptionProvider,
  switchTranscriptionProvider,
} from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

const SWITCH_ERRORS: Record<string, string> = {
  "transcriptionProvider.target_unavailable": "error.target_unavailable",
  "transcriptionProvider.switch_in_progress": "error.in_progress",
  "transcriptionProvider.already_active": "error.already_active",
  "transcriptionProvider.unknown_target": "error.unknown_target",
};

export function TranscriptionScreen() {
  const t = useTranslations("system_transcription");
  const tSystem = useTranslations("system");
  const resource = useResource(() => getTranscriptionProvider());
  const [switching, setSwitching] = useState<string | null>(null);
  const [switchError, setSwitchError] = useState<unknown>(undefined);

  const activate = async (pluginId: string) => {
    setSwitching(pluginId);
    setSwitchError(undefined);
    await switchTranscriptionProvider(pluginId)
      .then((result) => result)
      .catch((cause: unknown) => setSwitchError(cause));
    // The provider may have been rolled back: always read again.
    await resource.reload();
    setSwitching(null);
  };

  const state = resource.data;
  const errorKey =
    switchError instanceof ApiError && switchError.code
      ? SWITCH_ERRORS[switchError.code]
      : undefined;

  return (
    <Page>
      <PageHeader
        title={t("page.title")}
        description={t("page.description")}
        breadcrumbs={[
          { label: tSystem("crumb.system"), href: "/system/platform" },
          {
            label: tSystem("crumb.transcription"),
            href: "/system/transcription",
          },
        ]}
      />
      <InlineNotice tone="warn" title={t("consent.title")}>
        {t("consent.body")}
      </InlineNotice>

      {state === undefined && resource.loading && (
        <Pane title={t("state.pane")}>
          <FactGrid columns={2}>
            <Skeleton height={36} />
            <Skeleton height={36} />
          </FactGrid>
        </Pane>
      )}
      {state === undefined && !resource.loading && (
        <ErrorBlock
          title={t("state.pane")}
          error={resource.error}
          onRetry={() => void resource.reload()}
        />
      )}
      {state && (
        <>
          <Pane title={t("state.pane")}>
            <FactGrid columns={2}>
              <Fact label={t("state.active")}>
                {state.activeProviderId ? (
                  <Code>{state.activeProviderId}</Code>
                ) : (
                  t("state.none")
                )}
              </Fact>
              <Fact label={t("state.published")}>
                {state.capabilityPublished ? (
                  <Status tone="ok">
                    {t("state.published_yes", {
                      provider: state.activeProvider ?? "?",
                    })}
                  </Status>
                ) : state.activeProviderId ? (
                  <Status tone="warn">{t("state.key_missing")}</Status>
                ) : (
                  <Status tone="rest">{t("state.published_no")}</Status>
                )}
              </Fact>
            </FactGrid>
          </Pane>

          <Pane flush title={t("provider.pane")}>
            {state.providers.length === 0 ? (
              <div className="flex flex-col gap-8 p-14">
                <span className="text-15 text-ink">{t("provider.empty")}</span>
                <TextLink
                  href="/capabilities/plugins"
                  icon="arrow-right"
                  className="self-start"
                >
                  {t("provider.open_store")}
                </TextLink>
              </div>
            ) : (
              <TableScroll>
                <Table>
                  <thead>
                    <tr>
                      <Th>{t("provider.name")}</Th>
                      <Th>{t("provider.plugin")}</Th>
                      <Th>{t("provider.state")}</Th>
                      <Th />
                    </tr>
                  </thead>
                  <tbody>
                    {state.providers.map((provider) => (
                      <tr key={provider.pluginId}>
                        <Td strong>{provider.label}</Td>
                        <Td>
                          <Code color="text">{provider.pluginId}</Code>
                        </Td>
                        <Td>
                          {provider.active ? (
                            <Status tone="ok">{t("provider.active")}</Status>
                          ) : (
                            <Status tone="rest">
                              {t("provider.inactive")}
                            </Status>
                          )}
                        </Td>
                        <Td align="right">
                          {!provider.active && (
                            <Button
                              size={32}
                              loading={switching === provider.pluginId}
                              disabled={switching !== null}
                              onClick={() => void activate(provider.pluginId)}
                            >
                              {t("provider.activate")}
                            </Button>
                          )}
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </TableScroll>
            )}
          </Pane>
        </>
      )}
      {Boolean(switchError) && (
        <ErrorBlock
          error={switchError}
          what={errorKey ? t(errorKey) : t("error.switch_failed")}
        />
      )}
    </Page>
  );
}
