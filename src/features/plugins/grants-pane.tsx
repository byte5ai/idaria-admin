"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";

import {
  Button,
  Code,
  ConfirmDialog,
  ErrorBlock,
  Hint,
  InlineNotice,
  Pane,
  Prose,
  Row,
  Skeleton,
  Stack,
  Status,
  Switch,
  Table,
  TableScroll,
  Td,
  Th,
} from "@/components/ui";
import {
  ApiError,
  getPluginGrants,
  type PluginGrantsView,
  setPluginGrants,
} from "@/lib/core/api";
import { serverErrorMessage } from "@/lib/core/api-error-message";

import {
  directMessagesOf,
  type PolicyDraft,
  policyProblems,
  showsDirectMessages,
  widensToDirectory,
} from "./direct-messages-policy";
import { DirectMessagesSection } from "./direct-messages-section";
import { DirectSendsList } from "./direct-sends-list";
import { GrantState, OptionalRequires } from "./grant-step";
import {
  grantsPayload,
  type GrantsSelection,
  grantsSelectionOf,
  isEmptyGrantsPayload,
  isGrantsRevisionConflict,
  isRevisionReadable,
  toggled,
  withExpectedRevision,
} from "./grants-selection";
import { kernelCapabilityGrants } from "./kernel-capability-grants";
import { useKernelCapabilityText } from "./kernel-capability-text";
import {
  networkHostsOf,
  showsTlsTrust,
  storedTlsTrustOf,
  type TlsTrustEntry,
} from "./tls-trust";
import { TlsTrustSection } from "./tls-trust-section";

/** Kernel refusals whose message names the exact problem (ADR-0395,
 *  ADR-0420). */
const TLS_TRUST_CODES = new Set([
  "runtime.invalid_tls_trust",
  "runtime.tls_trust_host_not_allowed",
  "runtime.invalid_direct_messages",
  "runtime.direct_messages_unknown_agent",
  "runtime.direct_messages_unknown_person",
  "runtime.direct_messages_channel_not_declared",
]);

function tlsTrustDetail(error: unknown): string | null {
  if (!(error instanceof ApiError) || !TLS_TRUST_CODES.has(error.code ?? "")) {
    return null;
  }
  return serverErrorMessage(error);
}

/** ADR-0407: a kernel capability row, named by the kernel, id in mono. */
function CapabilityLabel({ view, id }: { view: PluginGrantsView; id: string }) {
  const t = useTranslations("plugins");
  const detail = useKernelCapabilityText()(view, id);
  return (
    <>
      {t("grant.kernel_capability_row", { name: detail.name })}{" "}
      <Code>{id}</Code>
      {detail.tools.length > 0 && (
        <span className="block font-mono text-12 font-normal text-meta">
          {detail.tools.join(", ")}
        </span>
      )}
      <span className="block max-w-[72ch] text-12 font-normal text-meta">
        {detail.body}
      </span>
    </>
  );
}

/** Declared versus granted. Starts from what is actually granted. */
export function GrantsPane({
  pluginId,
  onChanged,
}: {
  pluginId: string;
  onChanged: () => void;
}) {
  const t = useTranslations("plugins");
  const [view, setView] = useState<PluginGrantsView | null>(null);
  const [selection, setSelection] = useState<GrantsSelection>({
    paths: [],
    tls: [],
    capabilities: [],
    capabilitiesTouched: false,
    directMessages: null,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<unknown>(undefined);
  /** idaria-admin#51 — the save was refused because the view was stale. */
  const [conflict, setConflict] = useState(false);
  /** ADR-0420 — the save widens direct messages to the whole directory. */
  const [confirmDirectory, setConfirmDirectory] = useState(false);

  /** `true` when the stored state was read. */
  const load = useCallback(
    async (): Promise<boolean> =>
      getPluginGrants(pluginId)
        .then((next) => {
          setView(next);
          setSelection(grantsSelectionOf(next));
          setError(undefined);
          setLoading(false);
          return true;
        })
        .catch((cause: unknown) => {
          setError(cause);
          setLoading(false);
          return false;
        }),
    [pluginId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  /** Asks first when the save lets the plugin reach the whole directory. */
  const requestSave = () => {
    const dm = view ? directMessagesOf(view) : null;
    if (dm && selection.directMessages) {
      if (widensToDirectory(dm, selection.directMessages)) {
        setConfirmDirectory(true);
        return;
      }
    }
    void save();
  };

  const setDirectMessages = (directMessages: PolicyDraft) => {
    setSaved(false);
    setSelection((current) => ({ ...current, directMessages }));
  };

  const save = async () => {
    setConfirmDirectory(false);
    if (!view || !isRevisionReadable(view)) return;
    const payload = grantsPayload(view, selection);
    if (isEmptyGrantsPayload(payload)) return;
    setSaving(true);
    setSaved(false);
    setError(undefined);
    setConflict(false);
    await setPluginGrants(pluginId, withExpectedRevision(view, payload))
      .then((next) => {
        setView(next);
        setSelection(grantsSelectionOf(next));
        setSaved(true);
        onChanged();
        return next;
      })
      .catch(async (cause: unknown) => {
        if (!isGrantsRevisionConflict(cause)) return setError(cause);
        // Changed elsewhere since this view loaded: show the stored state;
        // the operator makes the change again on it. Should the reload
        // fail, the error says so instead of claiming a fresh view.
        if (await load()) {
          setConflict(true);
          onChanged();
        }
      });
    setSaving(false);
  };

  const togglePath = (path: string, on: boolean) => {
    setSaved(false);
    setSelection((current) => ({
      ...current,
      paths: toggled(current.paths, path, on),
    }));
  };

  const toggleCapability = (id: string, on: boolean) => {
    setSaved(false);
    setSelection((current) => ({
      ...current,
      capabilities: toggled(current.capabilities, id, on),
      capabilitiesTouched: true,
    }));
  };

  const setTls = (tls: TlsTrustEntry[]) => {
    setSaved(false);
    setSelection((current) => ({ ...current, tls }));
  };

  const body = () => {
    if (loading && !view) {
      return (
        <Stack>
          <Skeleton height={44} />
          <Skeleton height={44} />
        </Stack>
      );
    }
    if (!view) {
      return (
        <ErrorBlock
          error={error}
          what={t("grant.load_failed")}
          onRetry={() => {
            setLoading(true);
            void load();
          }}
        />
      );
    }
    const { declared, granted } = view;
    const capabilities = kernelCapabilityGrants(view);
    const drift =
      granted.sql_ledger !== null &&
      granted.sql_ledger !== (declared.sql?.ledger ?? null);
    const hasTable =
      declared.sql !== null ||
      declared.public_paths.length > 0 ||
      view.orphaned_public_paths.length > 0 ||
      capabilities.declared.length > 0 ||
      capabilities.orphaned.length > 0 ||
      drift;
    const hasTls = showsTlsTrust(view);
    const dm = directMessagesOf(view);
    const hasDirectMessages = showsDirectMessages(view);
    const policyInvalid =
      selection.directMessages !== null &&
      policyProblems(selection.directMessages).length > 0;
    if (!hasTable && !hasTls && !hasDirectMessages) {
      return (
        <Stack>
          <Prose>{t("grant.nothing_declared")}</Prose>
          <OptionalRequires view={view} />
        </Stack>
      );
    }
    const current = (on: boolean) => (
      <Hint>{t(on ? "grant.granted" : "grant.not_granted")}</Hint>
    );
    return (
      <Stack>
        <GrantState view={view} />
        {hasTable && (
          <TableScroll>
            <Table>
              <thead>
                <tr>
                  <Th>{t("grant.column_permission")}</Th>
                  <Th>{t("grant.column_declared")}</Th>
                  <Th>{t("grant.column_granted")}</Th>
                </tr>
              </thead>
              <tbody>
                {declared.sql && (
                  <tr>
                    <Td strong>
                      {t("grant.sql_ledger_row")}{" "}
                      <Code>{declared.sql.ledger}</Code>
                    </Td>
                    <Td>{t("grant.yes")}</Td>
                    <Td>
                      <Row gap={8}>
                        <Switch
                          aria-label={declared.sql.ledger}
                          checked={selection.sql === true}
                          disabled={saving}
                          onChange={(sql) => {
                            setSaved(false);
                            setSelection((value) => ({ ...value, sql }));
                          }}
                        />
                        {current(granted.sql)}
                      </Row>
                    </Td>
                  </tr>
                )}
                {declared.public_paths.map((path) => (
                  <tr key={path}>
                    <Td strong>
                      {t("grant.public_path_row")} <Code>{path}</Code>
                    </Td>
                    <Td>{t("grant.yes")}</Td>
                    <Td>
                      <Row gap={8}>
                        <Switch
                          aria-label={path}
                          checked={selection.paths.includes(path)}
                          disabled={saving}
                          onChange={(on) => togglePath(path, on)}
                        />
                        {current(granted.public_paths.includes(path))}
                      </Row>
                    </Td>
                  </tr>
                ))}
                {capabilities.declared.map((id) => (
                  <tr key={id}>
                    <Td strong>
                      <CapabilityLabel view={view} id={id} />
                    </Td>
                    <Td>{t("grant.yes")}</Td>
                    <Td>
                      <Row gap={8}>
                        <Switch
                          aria-label={id}
                          checked={selection.capabilities.includes(id)}
                          disabled={saving}
                          onChange={(on) => toggleCapability(id, on)}
                        />
                        {current(capabilities.granted.includes(id))}
                      </Row>
                    </Td>
                  </tr>
                ))}
                {drift && (
                  <tr>
                    <Td strong>
                      {t("grant.sql_ledger_row")}{" "}
                      <Code>{granted.sql_ledger}</Code>
                    </Td>
                    <Td>
                      <Status tone="warn">
                        {t("grant.no_longer_requested")}
                      </Status>
                    </Td>
                    <Td>{t("grant.drift_cleared_by_apply")}</Td>
                  </tr>
                )}
                {view.orphaned_public_paths.map((path) => (
                  <tr key={path}>
                    <Td strong>
                      {t("grant.public_path_row")} <Code>{path}</Code>
                    </Td>
                    <Td>
                      <Status tone="warn">
                        {t("grant.no_longer_requested")}
                      </Status>
                    </Td>
                    <Td>{t("grant.orphan_removed_by_apply")}</Td>
                  </tr>
                ))}
                {capabilities.orphaned.map((id) => (
                  <tr key={id}>
                    <Td strong>
                      <CapabilityLabel view={view} id={id} />
                    </Td>
                    <Td>
                      <Status tone="warn">
                        {t("grant.no_longer_requested")}
                      </Status>
                    </Td>
                    <Td>{t("grant.orphan_removed_by_apply")}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </TableScroll>
        )}
        {declared.public_paths.length > 0 && (
          <Hint>{t("grant.public_paths_intro")}</Hint>
        )}
        {capabilities.declared.length > 0 && (
          <Hint>{t("grant.kernel_capabilities_intro")}</Hint>
        )}
        {hasTls && (
          <TlsTrustSection
            networkHosts={networkHostsOf(view)}
            stored={storedTlsTrustOf(view)}
            selection={selection.tls}
            disabled={saving}
            onChange={setTls}
          />
        )}
        {hasDirectMessages && dm && selection.directMessages && (
          <DirectMessagesSection
            dm={dm}
            draft={selection.directMessages}
            disabled={saving}
            onChange={setDirectMessages}
          />
        )}
        <OptionalRequires view={view} />
        <Row gap={12}>
          <Button
            variant="primary"
            size={32}
            loading={saving}
            disabled={
              !isRevisionReadable(view) ||
              policyInvalid ||
              isEmptyGrantsPayload(grantsPayload(view, selection))
            }
            onClick={requestSave}
          >
            {t("grant.apply")}
          </Button>
          <Hint>{saved ? t("grant.saved") : t("grant.apply_hint")}</Hint>
        </Row>
        {!isRevisionReadable(view) && (
          <InlineNotice
            tone="warn"
            title={t("grant.unreadable_title")}
            actions={
              <Button size={32} onClick={() => void load()}>
                {t("grant.reload")}
              </Button>
            }
          >
            {t("grant.unreadable_body")}
          </InlineNotice>
        )}
        {conflict && (
          <InlineNotice tone="warn" title={t("grant.conflict_title")}>
            {t("grant.conflict_body")}
          </InlineNotice>
        )}
        <ConfirmDialog
          open={confirmDirectory}
          level={2}
          tone="warn"
          title={t("direct_messages.confirm_title")}
          confirmLabel={t("direct_messages.confirm_action")}
          confirmVariant="primary"
          acknowledgeLabel={t("direct_messages.confirm_acknowledge")}
          busy={saving}
          onConfirm={() => void save()}
          onCancel={() => setConfirmDirectory(false)}
          onClose={() => setConfirmDirectory(false)}
        >
          {t("direct_messages.confirm_body", {
            total: selection.directMessages?.dailyLimitTotal ?? 0,
            perRecipient: selection.directMessages?.dailyLimitPerRecipient ?? 1,
          })}
        </ConfirmDialog>
        {error !== undefined && (
          <Stack gap={6}>
            <ErrorBlock error={error} what={t("grant.save_failed")} />
            {tlsTrustDetail(error) && (
              <Hint>
                {t("grant.server_message", {
                  message: tlsTrustDetail(error) ?? "",
                })}
              </Hint>
            )}
          </Stack>
        )}
        {hasDirectMessages && <DirectSendsList pluginId={pluginId} />}
      </Stack>
    );
  };

  return (
    <div id="grants" className="scroll-mt-24">
      <Pane title={t("grant.title")} pad={16} gap={16}>
        {body()}
      </Pane>
    </div>
  );
}
