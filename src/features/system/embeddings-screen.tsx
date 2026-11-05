"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";

import {
  Button,
  Code,
  ErrorBlock,
  Fact,
  FactGrid,
  Hint,
  InlineNotice,
  Page,
  PageHeader,
  Pane,
  ProgressBeam,
  Skeleton,
  Stack,
  Status,
  type StatusTone,
  Table,
  TableScroll,
  Td,
  TextLink,
  Th,
} from "@/components/ui";
import {
  ApiError,
  type EmbeddingCapabilityGap,
  type EmbeddingDedupThresholdResult,
  type EmbeddingGateState,
  type EmbeddingProviderState,
  getEmbeddingProvider,
  getLocalEmbeddingModel,
  type LocalEmbeddingModelState,
  reactivateEmbeddingProvider,
  startLocalEmbeddingModelFetch,
} from "@/lib/core/api";
import { trackResourceLoad } from "@/lib/resource-activity";

import { EmbeddingSwitch } from "./embeddings-switch";

const POLL_MS = 10_000;
const DOWNLOAD_POLL_MS = 2_000;
const MB = 1024 * 1024;

const IN_PROGRESS = new Set([
  "vector-columns-migrated",
  "stale-vector-clear-complete",
]);
const CLEAR_PENDING = "stale-vector-clear-pending";

const REACTIVATE_ERRORS: Record<string, string> = {
  "embeddingProvider.corpus_not_empty": "error.corpus_not_empty",
  "embeddingProvider.no_active_provider": "error.no_provider",
  "embeddingProvider.switch_in_progress": "error.in_progress",
};

function gateTone(gate: EmbeddingGateState): StatusTone {
  if (gate.reason !== undefined && IN_PROGRESS.has(gate.reason)) {
    return "neutral";
  }
  if (gate.reason === CLEAR_PENDING) return "warn";
  return gate.vectorWritesAllowed ? "ok" : "down";
}

function gapKey(gap: EmbeddingCapabilityGap | null | undefined): string {
  switch (gap) {
    case "missing-weights":
      return "gap.missing_weights";
    case "missing-credentials":
      return "gap.missing_credentials";
    case "no-active-provider":
      return "gap.no_provider";
    case "not-published":
      return "gap.not_published";
    default:
      return "gap.generic";
  }
}

function GatePane({ gate }: { gate: EmbeddingGateState | null }) {
  const t = useTranslations("system_embeddings");
  if (gate === null) {
    return (
      <Pane title={t("gate.pane")}>
        <Hint>{t("gate.none")}</Hint>
      </Pane>
    );
  }
  return (
    <Pane title={t("gate.pane")}>
      <Stack>
        <FactGrid columns={2}>
          <Fact label={t("gate.writes")}>
            <Status tone={gateTone(gate)}>
              {t(gate.vectorWritesAllowed ? "gate.allowed" : "gate.blocked")}
            </Status>
          </Fact>
          <Fact label={t("gate.status")}>
            <Code>{gate.status}</Code>
          </Fact>
          {gate.reason !== undefined && (
            <Fact label={t("gate.reason")}>
              <Code>{gate.reason}</Code>
            </Fact>
          )}
          {gate.detail !== undefined && (
            <Fact label={t("gate.detail")}>{gate.detail}</Fact>
          )}
        </FactGrid>
        {gate.reason === "vector-columns-migrated" && (
          <Hint>{t("gate.migrating")}</Hint>
        )}
        {gate.reason === "stale-vector-clear-complete" && (
          <Hint>{t("gate.clear_complete")}</Hint>
        )}
        {gate.reason === CLEAR_PENDING && (
          <Hint>{t("gate.clear_pending")}</Hint>
        )}
      </Stack>
    </Pane>
  );
}

function CorpusPane({ state }: { state: EmbeddingProviderState }) {
  const t = useTranslations("system_embeddings");
  const format = useFormatter();
  const dimensions = (value: number | null) =>
    value === null ? t("value.unknown") : t("value.dimensions", { value });
  const count = (value: number | null) =>
    value === null ? t("value.unknown") : format.number(value);

  return (
    <Pane flush={state.columns.length > 0} title={t("corpus.pane")}>
      <Stack className={state.columns.length > 0 ? "p-14" : undefined}>
        {state.corpus === null ? (
          <Hint>{t("corpus.none")}</Hint>
        ) : (
          <FactGrid columns={3}>
            <Fact label={t("corpus.model")}>
              <Code>{state.corpus.modelId}</Code>
            </Fact>
            <Fact label={t("corpus.dimensions")}>
              {dimensions(state.corpus.dimensions)}
            </Fact>
            <Fact label={t("corpus.vectors")}>
              {count(state.storedVectorTotal)}
            </Fact>
          </FactGrid>
        )}
        {state.corpus?.clearPending === true && (
          <Status tone="warn">{t("corpus.clear_pending")}</Status>
        )}
        {!state.graphAvailable && <Hint>{t("corpus.no_graph")}</Hint>}
        {state.corpusError !== null && (
          <Status tone="down" className="whitespace-normal!">
            {t("corpus.read_failed", { message: state.corpusError })}
          </Status>
        )}
      </Stack>
      {state.columns.length > 0 && (
        <TableScroll>
          <Table>
            <thead>
              <tr>
                <Th>{t("corpus.column")}</Th>
                <Th>{t("corpus.dimensions")}</Th>
                <Th>{t("corpus.vectors")}</Th>
              </tr>
            </thead>
            <tbody>
              {state.columns.map((column) => (
                <tr key={`${column.table}.${column.column}`}>
                  <Td strong>
                    <Code>{`${column.table}.${column.column}`}</Code>
                  </Td>
                  <Td>{dimensions(column.declaredDimensions)}</Td>
                  <Td>{count(column.storedVectors)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableScroll>
      )}
    </Pane>
  );
}

function LocalModelPane({
  model,
  state,
  starting,
  error,
  onFetch,
  reactivating,
  onReactivate,
}: {
  model: LocalEmbeddingModelState;
  state: EmbeddingProviderState;
  starting: boolean;
  error: unknown;
  onFetch: () => void;
  reactivating: boolean;
  onReactivate: () => void;
}) {
  const t = useTranslations("system_embeddings");
  const format = useFormatter();
  const mb = (bytes: number) => format.number(Math.round(bytes / MB));

  if (model.missingFiles.length === 0) {
    if (model.job.state !== "done") return null;
    return (
      <InlineNotice
        tone="info"
        title={t("local.ready")}
        actions={
          state.capabilityPublished ? undefined : (
            <Button size={32} loading={reactivating} onClick={onReactivate}>
              {t("button.reactivate")}
            </Button>
          )
        }
      />
    );
  }

  const { job } = model;
  const running = job.state === "running";
  const percent =
    job.totalBytes > 0
      ? (job.downloadedBytes / job.totalBytes) * 100
      : undefined;

  return (
    <Pane
      title={t("local.pane")}
      description={t("local.body", { size: mb(model.totalBytes) })}
    >
      <Stack>
        <Code color="text">{model.modelDir}</Code>
        {running ? (
          <Stack gap={6}>
            <ProgressBeam label={t("local.pane")} value={percent} />
            <Hint>
              {t("local.progress", {
                done: mb(job.downloadedBytes),
                total: mb(job.totalBytes),
                file: job.currentFile ?? "—",
              })}
            </Hint>
          </Stack>
        ) : (
          <Button
            variant="primary"
            size={32}
            className="self-start"
            loading={starting}
            onClick={onFetch}
          >
            {t("button.fetch")}
          </Button>
        )}
        {job.state === "failed" && job.error !== null && (
          <ErrorBlock what={t("local.failed")} details={job.error} />
        )}
        {Boolean(error) && (
          <ErrorBlock error={error} what={t("local.failed")} />
        )}
        <Hint>
          {t.rich("local.threshold", {
            code: (chunks) => <Code color="text">{chunks}</Code>,
          })}
        </Hint>
      </Stack>
    </Pane>
  );
}

function ReactivateResult({
  state,
  dedup,
}: {
  state: EmbeddingProviderState;
  dedup: EmbeddingDedupThresholdResult | null;
}) {
  const t = useTranslations("system_embeddings");
  const body =
    dedup?.applied === true
      ? t("reactivate.dedup_applied", { value: dedup.value ?? 0 })
      : dedup?.reason === "operator-set"
        ? t("reactivate.dedup_kept", {
            current: dedup.previous ?? "",
            recommended: dedup.value ?? 0,
          })
        : undefined;
  return (
    <InlineNotice
      tone="info"
      title={t(
        state.capabilityPublished
          ? "reactivate.published"
          : "reactivate.not_published",
      )}
    >
      {body}
    </InlineNotice>
  );
}

export function EmbeddingsScreen() {
  const t = useTranslations("system_embeddings");
  const tSystem = useTranslations("system");

  const [state, setState] = useState<EmbeddingProviderState | null>(null);
  const [loadError, setLoadError] = useState<unknown>(undefined);
  const [loading, setLoading] = useState(true);
  const [localModel, setLocalModel] = useState<LocalEmbeddingModelState | null>(
    null,
  );
  const [fetchStarting, setFetchStarting] = useState(false);
  const [fetchError, setFetchError] = useState<unknown>(undefined);
  const [reactivating, setReactivating] = useState(false);
  const [reactivateError, setReactivateError] = useState<unknown>(undefined);
  const [reactivated, setReactivated] = useState(false);
  const [dedup, setDedup] = useState<EmbeddingDedupThresholdResult | null>(
    null,
  );

  /** Silent re-read for the mount and the poll: never empties the page. */
  const refresh = useCallback(async () => {
    await getEmbeddingProvider()
      .then((next) => {
        setState(next);
        setLoadError(undefined);
        return next;
      })
      .catch((cause: unknown) => setLoadError(cause));
    // A keyed deployment has no keyless adapter: that must not blank the page.
    await getLocalEmbeddingModel()
      .then((next) => {
        setLocalModel(next);
        return next;
      })
      .catch(() => setLocalModel(null));
  }, []);

  useEffect(() => {
    void trackResourceLoad(refresh()).finally(() => setLoading(false));
  }, [refresh]);

  const downloading = localModel?.job.state === "running";

  useEffect(() => {
    const timer = setInterval(
      () => void refresh(),
      downloading ? DOWNLOAD_POLL_MS : POLL_MS,
    );
    return () => clearInterval(timer);
  }, [refresh, downloading]);

  const fetchWeights = async () => {
    setFetchStarting(true);
    setFetchError(undefined);
    await startLocalEmbeddingModelFetch()
      .then((result) => {
        setLocalModel(result);
        return result;
      })
      .catch(async (cause: unknown) => {
        // Someone else started it: read the state, the progress speaks.
        if (cause instanceof ApiError && cause.status === 409) await refresh();
        else setFetchError(cause);
      });
    setFetchStarting(false);
  };

  const reactivate = async () => {
    setReactivating(true);
    setReactivateError(undefined);
    setReactivated(false);
    setDedup(null);
    await reactivateEmbeddingProvider()
      .then((result) => {
        setState(result);
        setReactivated(true);
        setDedup(result.dedupThreshold ?? null);
        return result;
      })
      .catch((cause: unknown) => setReactivateError(cause));
    await refresh();
    setReactivating(false);
  };

  const reactivateKey =
    reactivateError instanceof ApiError && reactivateError.code
      ? REACTIVATE_ERRORS[reactivateError.code]
      : undefined;
  const forbidden =
    reactivateError instanceof ApiError && reactivateError.status === 403;

  const collision = state?.widthCollision;

  return (
    <Page>
      <PageHeader
        title={t("page.title")}
        description={t("page.description")}
        breadcrumbs={[
          { label: tSystem("crumb.system"), href: "/system/platform" },
          { label: tSystem("crumb.embeddings"), href: "/system/embeddings" },
        ]}
      />

      {loading && (
        <Pane title={t("state.pane")}>
          <FactGrid columns={4}>
            <Skeleton height={36} />
            <Skeleton height={36} />
            <Skeleton height={36} />
            <Skeleton height={36} />
          </FactGrid>
        </Pane>
      )}

      {!loading && state === null && (
        <ErrorBlock
          title={t("state.pane")}
          error={loadError}
          onRetry={() => void refresh()}
        />
      )}

      {Boolean(loadError) && state !== null && (
        <InlineNotice tone="warn" title={t("state.stale_title")}>
          {t("state.stale_body")}
        </InlineNotice>
      )}

      {state && !loading && (
        <>
          <Pane title={t("state.pane")} description={t("state.polling")}>
            <Stack>
              <FactGrid columns={4}>
                <Fact label={t("state.provider")}>
                  {state.activeProviderId ? (
                    <Code>{state.activeProviderId}</Code>
                  ) : (
                    t("state.none")
                  )}
                </Fact>
                <Fact label={t("state.model")}>
                  {state.activeModel ? (
                    <Code>{state.activeModel.modelId}</Code>
                  ) : (
                    "—"
                  )}
                </Fact>
                <Fact label={t("state.dimensions")}>
                  {state.activeModel
                    ? t("value.dimensions", {
                        value: state.activeModel.dimensions,
                      })
                    : t("value.unknown")}
                </Fact>
                <Fact label={t("state.auto_migrate")}>
                  {t(
                    state.autoMigrateVectorColumns
                      ? "state.auto_on"
                      : "state.auto_off",
                  )}
                </Fact>
              </FactGrid>
              <Hint>{t("state.auto_hint")}</Hint>
              {state.activeProviderId === null && (
                <TextLink
                  href="/capabilities/plugins"
                  icon="arrow-right"
                  className="self-start"
                >
                  {t("state.open_store")}
                </TextLink>
              )}
            </Stack>
          </Pane>

          {localModel !== null && (
            <LocalModelPane
              model={localModel}
              state={state}
              starting={fetchStarting}
              error={fetchError}
              onFetch={() => void fetchWeights()}
              reactivating={reactivating}
              onReactivate={() => void reactivate()}
            />
          )}

          {state.activeProviderId !== null && !state.capabilityPublished && (
            <InlineNotice tone="down" title={t("gap.title")}>
              {t(gapKey(state.capabilityGap))}
            </InlineNotice>
          )}

          {collision != null && (
            <InlineNotice
              tone={collision.columnsEmpty === true ? "warn" : "down"}
              title={t("collision.title")}
              actions={
                collision.columnsEmpty === true ? (
                  <Button
                    size={32}
                    loading={reactivating}
                    onClick={() => void reactivate()}
                  >
                    {t("button.rebuild")}
                  </Button>
                ) : undefined
              }
            >
              {t("collision.body", {
                provider: collision.providerDimensions ?? 0,
                columns: collision.columnDimensions ?? 0,
              })}{" "}
              {t(
                collision.columnsEmpty === true
                  ? "collision.empty"
                  : collision.columnsEmpty === false
                    ? "collision.populated"
                    : "collision.unknown",
              )}
            </InlineNotice>
          )}

          {Boolean(reactivateError) && (
            <ErrorBlock
              error={reactivateError}
              what={
                forbidden
                  ? t("error.forbidden")
                  : reactivateKey
                    ? t(reactivateKey)
                    : undefined
              }
            />
          )}

          {reactivated && !reactivateError && (
            <ReactivateResult state={state} dedup={dedup} />
          )}

          {state.providerDrift != null && (
            <InlineNotice tone="warn" title={t("drift.title")}>
              {t("drift.body", {
                active: state.providerDrift.activeModelId,
                gate: state.providerDrift.gateModelId,
              })}
            </InlineNotice>
          )}

          <GatePane gate={state.gate} />
          <CorpusPane state={state} />
          <EmbeddingSwitch
            state={state}
            onState={setState}
            onRefresh={refresh}
          />
        </>
      )}
    </Page>
  );
}
