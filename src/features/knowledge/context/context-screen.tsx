"use client";

import { useTranslations } from "next-intl";
import { useCallback, useMemo, useState } from "react";

import {
  Button,
  Code,
  EmptyState,
  ErrorBlock,
  Hint,
  Icon,
  InlineNotice,
  Pane,
  Pre,
  Row,
  Skeleton,
  Stack,
  Status,
  Tabs,
  TextLink,
} from "@/components/ui";
import { cn } from "@/lib/cn";
import {
  ApiError,
  getMemoryBackend,
  type MemoryPromotionReceipt,
} from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { listContextDirectory, readContextFile } from "../knowledge-api";
import { KnowledgePage, useKnowledgeCrumbs } from "../shared/page-shell";
import { SourceFailure } from "../shared/source-failure";
import {
  axisRoot,
  basename,
  CONTEXTS_ROOT,
  crumbsOf,
  endpointMissing,
  formatBytes,
  isPromotableAxis,
  parentOf,
  parseContextPath,
  pathGone,
  type PromoteSource,
  tierRoot,
} from "./context-paths";
import { ContextTree } from "./context-tree";
import { MarkdownView } from "./markdown-view";
import { PromoteModal } from "./promote-modal";
import { PromotionLog } from "./promotion-log";

type RightTab = "file" | "log";

export function ContextScreen() {
  const t = useTranslations("memory_context");
  const crumbs = useKnowledgeCrumbs();
  const backend = useResource(() => getMemoryBackend(), []);
  const root = useResource(() => listContextDirectory(CONTEXTS_ROOT), []);
  const [cwd, setCwd] = useState(CONTEXTS_ROOT);
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<RightTab>("file");
  const [promoteSource, setPromoteSource] = useState<PromoteSource | null>(
    null,
  );
  const [teamKeys, setTeamKeys] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [logToken, setLogToken] = useState(0);

  const directory = useResource(() => listContextDirectory(cwd), [cwd]);
  const file = useResource(
    () => (selected ? readContextFile(selected) : Promise.resolve("")),
    [selected],
  );

  const agents = useMemo(
    () =>
      (root.data?.entries ?? [])
        .filter(
          (entry) => entry.isDirectory && entry.virtualPath !== CONTEXTS_ROOT,
        )
        .map((entry) => basename(entry.virtualPath))
        .sort((a, b) => a.localeCompare(b)),
    [root.data],
  );

  const entries = useMemo(
    () =>
      (directory.data?.entries ?? [])
        .filter((entry) => entry.virtualPath !== cwd)
        .sort((a, b) =>
          a.isDirectory === b.isDirectory
            ? a.virtualPath.localeCompare(b.virtualPath)
            : a.isDirectory
              ? -1
              : 1,
        ),
    [directory.data, cwd],
  );

  const cwdContext = parseContextPath(cwd);
  const selectedContext = selected ? parseContextPath(selected) : null;
  const logAgent = selectedContext?.agentSlug ?? cwdContext?.agentSlug ?? null;
  const promotable =
    selectedContext !== null &&
    isPromotableAxis(selectedContext.axis) &&
    selectedContext.relPath.length > 0;

  const navigate = useCallback((path: string) => {
    setCwd(path);
    setSelected(null);
    setTab("file");
    setNotice(null);
  }, []);

  const openPromote = async () => {
    if (!selectedContext || !isPromotableAxis(selectedContext.axis)) return;
    const teams = axisRoot(selectedContext.agentSlug, "team");
    const keys = await listContextDirectory(teams)
      .then((res) =>
        res.entries
          .filter((entry) => entry.isDirectory && entry.virtualPath !== teams)
          .map((entry) => basename(entry.virtualPath))
          .sort((a, b) => a.localeCompare(b)),
      )
      .catch(() => [] as string[]);
    setTeamKeys(keys);
    setPromoteSource({ ...selectedContext, axis: selectedContext.axis });
  };

  const promoted = (receipt: MemoryPromotionReceipt) => {
    setPromoteSource(null);
    setNotice(t("promote.success", { path: receipt.targetPath }));
    setLogToken(logToken + 1);
    if (receipt.mode === "move") setSelected(null);
    void directory.reload();
  };

  const reload = () => {
    void root.reload();
    void directory.reload();
    if (selected) void file.reload();
  };

  const storage = backend.data?.current;
  const parent = parentOf(cwd);

  return (
    <KnowledgePage
      breadcrumbs={[crumbs.root, { label: t("title.page") }]}
      title={t("title.page")}
      description={t("description.page")}
      actions={
        <>
          {storage === "postgres" && (
            <Status tone="ok">{t("storage.postgres")}</Status>
          )}
          {storage === "inmemory" && (
            <Status tone="warn">{t("storage.inmemory")}</Status>
          )}
          <Button
            size={32}
            icon="refresh"
            loading={directory.loading}
            onClick={reload}
          >
            {t("button.reload")}
          </Button>
        </>
      }
    >
      {notice && (
        <InlineNotice
          tone="info"
          title={notice}
          onDismiss={() => setNotice(null)}
          dismissLabel={t("button.dismiss")}
        />
      )}
      {root.error !== undefined ? (
        <SourceFailure
          error={root.error}
          title={t("title.page")}
          unavailable={
            endpointMissing(root.error, CONTEXTS_ROOT)
              ? t("error.endpoint_missing")
              : undefined
          }
          onRetry={() => void root.reload()}
        />
      ) : root.data && agents.length === 0 ? (
        <EmptyState
          message={t("empty.none")}
          hint={t("empty.hint")}
          action={
            <TextLink
              icon="refresh"
              className="self-start"
              onClick={() => void root.reload()}
            >
              {t("button.reload")}
            </TextLink>
          }
        />
      ) : (
        <div className="grid grid-cols-[340px_minmax(0,1fr)] items-start gap-20">
          <Stack gap={20}>
            <Pane pad={14} title={t("title.tree")}>
              {root.loading && !root.data ? (
                <Stack gap={8}>
                  <Skeleton height={14} width="70%" />
                  <Skeleton height={14} width="50%" />
                </Stack>
              ) : (
                <ContextTree
                  agents={agents}
                  active={cwdContext}
                  onSelect={(ref) => navigate(tierRoot(ref))}
                />
              )}
            </Pane>
            <Pane pad={14} title={t("title.directory")}>
              <Stack gap={8}>
                <Row gap={4}>
                  {crumbsOf(cwd).map((crumb, index) => (
                    <span
                      key={crumb.path}
                      className="inline-flex max-w-full items-center gap-4"
                    >
                      {index > 0 && <span className="text-dim">/</span>}
                      <button
                        type="button"
                        className="max-w-120 cursor-pointer truncate border-0 bg-transparent p-0 font-mono text-12 text-meta hover:text-ink"
                        onClick={() => navigate(crumb.path)}
                      >
                        {crumb.label}
                      </button>
                    </span>
                  ))}
                </Row>
                {parent && (
                  <div>
                    <Button
                      size={32}
                      variant="ghost"
                      icon="chevron-left"
                      onClick={() => navigate(parent)}
                    >
                      {t("directory.up")}
                    </Button>
                  </div>
                )}
                {directory.error !== undefined ? (
                  <DirectoryFailure
                    error={directory.error}
                    path={cwd}
                    onRetry={() => void directory.reload()}
                  />
                ) : directory.loading && !directory.data ? (
                  <Skeleton height={14} width="60%" />
                ) : entries.length === 0 ? (
                  <Hint>{t("directory.empty")}</Hint>
                ) : (
                  <div className="flex flex-col gap-2">
                    {entries.map((entry) => (
                      <button
                        key={entry.virtualPath}
                        type="button"
                        aria-current={
                          selected === entry.virtualPath ? "true" : undefined
                        }
                        className={cn(
                          "flex w-full cursor-pointer items-center gap-8 rounded-menu border-0 bg-transparent px-8 py-6 text-left text-13 text-text hover:bg-surface",
                          selected === entry.virtualPath &&
                            "bg-surface text-ink",
                        )}
                        onClick={() => {
                          if (entry.isDirectory) {
                            navigate(entry.virtualPath);
                            return;
                          }
                          setSelected(entry.virtualPath);
                          setTab("file");
                        }}
                      >
                        {entry.isDirectory && (
                          <Icon
                            name="chevron-right"
                            size={12}
                            className="text-dim"
                          />
                        )}
                        <span className="min-w-0 flex-1 truncate font-mono text-12">
                          {basename(entry.virtualPath)}
                        </span>
                        {!entry.isDirectory && (
                          <span className="text-12 text-meta tabular-nums">
                            {formatBytes(entry.sizeBytes)}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </Stack>
            </Pane>
          </Stack>

          <Pane
            pad={16}
            title={
              selected ? <Code>{basename(selected)}</Code> : t("title.content")
            }
            actions={
              <Row gap={8}>
                {selectedContext && !isPromotableAxis(selectedContext.axis) && (
                  <Hint>{t("promote.members_blocked")}</Hint>
                )}
                <Button
                  size={32}
                  disabled={!promotable}
                  onClick={() => void openPromote()}
                >
                  {t("promote.open")}
                </Button>
              </Row>
            }
          >
            <Tabs
              aria-label={t("title.content")}
              items={[
                { value: "file" as const, label: t("tab.file") },
                { value: "log" as const, label: t("tab.log") },
              ]}
              value={tab}
              onChange={setTab}
            />
            {tab === "log" ? (
              <PromotionLog agentSlug={logAgent} token={logToken} />
            ) : !selected ? (
              <Hint>{t("file.pick")}</Hint>
            ) : file.error !== undefined ? (
              <DirectoryFailure
                error={file.error}
                path={selected}
                onRetry={() => void file.reload()}
              />
            ) : file.loading ? (
              <Stack gap={8}>
                <Skeleton height={14} width="80%" />
                <Skeleton height={14} width="60%" />
              </Stack>
            ) : selected.endsWith(".md") ? (
              <MarkdownView source={file.data ?? ""} />
            ) : (
              <Pre>{file.data ?? ""}</Pre>
            )}
          </Pane>
        </div>
      )}
      {promoteSource && (
        <PromoteModal
          source={promoteSource}
          teamKeys={teamKeys}
          onClose={() => setPromoteSource(null)}
          onPromoted={promoted}
        />
      )}
    </KnowledgePage>
  );
}

function DirectoryFailure({
  error,
  path,
  onRetry,
}: {
  error: unknown;
  path: string;
  onRetry: () => void;
}) {
  const t = useTranslations("memory_context");
  if (error instanceof ApiError && error.status === 401) {
    return <SourceFailure error={error} title={t("title.directory")} />;
  }
  const what = pathGone(error, path)
    ? t("error.path_gone")
    : endpointMissing(error, path)
      ? t("error.endpoint_missing")
      : error instanceof ApiError && error.status === 403
        ? t("error.forbidden")
        : undefined;
  return <ErrorBlock error={error} what={what} onRetry={onRetry} />;
}
