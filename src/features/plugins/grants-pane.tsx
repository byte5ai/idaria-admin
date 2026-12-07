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
  getPluginGrants,
  type PluginGrantsView,
  setPluginGrants,
} from "@/lib/core/api";

import {
  grantsBody,
  type GrantSelection,
  isEmptyGrantsBody,
  kernelCapabilityGrants,
  selectionOf,
  toggled,
} from "./grant-selection";
import { GrantState, OptionalRequires } from "./grant-step";
import { useKernelCapabilityText } from "./kernel-capability-text";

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
  const [selection, setSelection] = useState<GrantSelection>({
    paths: [],
    capabilities: [],
    capabilitiesTouched: false,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<unknown>(undefined);

  const load = useCallback(async () => {
    await getPluginGrants(pluginId)
      .then((next) => {
        setView(next);
        setSelection(selectionOf(next));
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
    const body = grantsBody(view, selection);
    if (isEmptyGrantsBody(body)) return;
    setSaving(true);
    setSaved(false);
    setError(undefined);
    await setPluginGrants(pluginId, body)
      .then((next) => {
        setView(next);
        setSelection(selectionOf(next));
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
    const nothing =
      declared.sql === null &&
      declared.public_paths.length === 0 &&
      view.orphaned_public_paths.length === 0 &&
      capabilities.declared.length === 0 &&
      capabilities.orphaned.length === 0 &&
      !drift;
    if (nothing) {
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
        {declared.public_paths.length > 0 && (
          <Hint>{t("grant.public_paths_intro")}</Hint>
        )}
        {capabilities.declared.length > 0 && (
          <Hint>{t("grant.kernel_capabilities_intro")}</Hint>
        )}
        <OptionalRequires view={view} />
        <Row gap={12}>
          <Button
            variant="primary"
            size={32}
            loading={saving}
            disabled={isEmptyGrantsBody(grantsBody(view, selection))}
            onClick={() => void save()}
          >
            {t("grant.apply")}
          </Button>
          <Hint>{saved ? t("grant.saved") : t("grant.apply_hint")}</Hint>
        </Row>
        {error !== undefined && (
          <ErrorBlock error={error} what={t("grant.save_failed")} />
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
