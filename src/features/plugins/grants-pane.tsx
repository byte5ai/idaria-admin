"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";

import {
  Button,
  Code,
  ErrorBlock,
  Hint,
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

import { GrantState, OptionalRequires } from "./grant-step";
import {
  grantsPayload,
  type GrantsSelection,
  grantsSelectionOf,
} from "./grants-selection";
import {
  networkHostsOf,
  showsTlsTrust,
  storedTlsTrustOf,
  type TlsTrustEntry,
} from "./tls-trust";
import { TlsTrustSection } from "./tls-trust-section";

/** Kernel refusals whose message names the exact problem (ADR-0395). */
const TLS_TRUST_CODES = new Set([
  "runtime.invalid_tls_trust",
  "runtime.tls_trust_host_not_allowed",
]);

function tlsTrustDetail(error: unknown): string | null {
  if (!(error instanceof ApiError) || !TLS_TRUST_CODES.has(error.code ?? "")) {
    return null;
  }
  return serverErrorMessage(error);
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
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<unknown>(undefined);

  const load = useCallback(async () => {
    await getPluginGrants(pluginId)
      .then((next) => {
        setView(next);
        setSelection(grantsSelectionOf(next));
        setError(undefined);
        setLoading(false);
        return next;
      })
      .catch((cause: unknown) => {
        setError(cause);
        setLoading(false);
      });
  }, [pluginId]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    if (!view) return;
    setSaving(true);
    setSaved(false);
    setError(undefined);
    await setPluginGrants(pluginId, grantsPayload(view, selection))
      .then((next) => {
        setView(next);
        setSelection(grantsSelectionOf(next));
        setSaved(true);
        onChanged();
        return next;
      })
      .catch((cause: unknown) => setError(cause));
    setSaving(false);
  };

  const togglePath = (path: string, on: boolean) => {
    setSaved(false);
    setSelection((current) => ({
      ...current,
      paths: on
        ? [...current.paths, path]
        : current.paths.filter((entry) => entry !== path),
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
    const drift =
      granted.sql_ledger !== null &&
      granted.sql_ledger !== (declared.sql?.ledger ?? null);
    const hasTable =
      declared.sql !== null ||
      declared.public_paths.length > 0 ||
      view.orphaned_public_paths.length > 0 ||
      drift;
    const hasTls = showsTlsTrust(view);
    if (!hasTable && !hasTls) {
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
              </tbody>
            </Table>
          </TableScroll>
        )}
        {declared.public_paths.length > 0 && (
          <Hint>{t("grant.public_paths_intro")}</Hint>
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
        <OptionalRequires view={view} />
        <Row gap={12}>
          <Button
            variant="primary"
            size={32}
            loading={saving}
            onClick={() => void save()}
          >
            {t("grant.apply")}
          </Button>
          <Hint>{saved ? t("grant.saved") : t("grant.apply_hint")}</Hint>
        </Row>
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
