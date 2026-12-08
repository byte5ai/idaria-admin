"use client";

import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  Button,
  Code,
  ErrorBlock,
  Hint,
  InlineNotice,
  Pane,
  Row,
  Skeleton,
  Stack,
  Status,
  Table,
  TableScroll,
  Td,
  TextLink,
  Th,
  Tr,
} from "@/components/ui";
import {
  ApiError,
  getPluginGrants,
  listConductorRoles,
  type PluginGrantsView,
  setPluginGrants,
} from "@/lib/core/api";
import { serverErrorMessage } from "@/lib/core/api-error-message";
import { useResource } from "@/lib/use-resource";

import {
  AddPrincipal,
  type GroupList,
  GROUPS_HREF,
  PrincipalList,
} from "./access-scope-principals";
import {
  accessSaveGate,
  type AccessScopeConsent,
  accessScopesOf,
  accessScopesRequest,
  type BindingDraft,
  bindingsChanged,
  draftOf,
  localizedText,
  showsAccessScopes,
  withoutPrincipal,
  withPrincipal,
} from "./access-scopes";
import { isGrantsRevisionConflict } from "./grants-selection";

/** Kernel refusals whose message names the exact problem (ADR 0424). */
const DETAILED_CODES = new Set([
  "runtime.invalid_access_scopes",
  "runtime.invalid_access_scope_principal",
  "runtime.access_scope_not_declared",
  "runtime.access_scopes_unavailable",
]);

function refusalDetail(error: unknown): string | null {
  if (!(error instanceof ApiError) || !DETAILED_CODES.has(error.code ?? "")) {
    return null;
  }
  return serverErrorMessage(error);
}

type Loaded = { view: PluginGrantsView; consent: AccessScopeConsent };

function loadedOf(view: PluginGrantsView): Loaded | null {
  const consent = accessScopesOf(view);
  return consent ? { view, consent } : null;
}

/**
 * ADR 0424 — who may see what the plugin protects. One row per declared
 * scope with the people and groups bound to it; the save writes the complete
 * set with the revision of the view it was made on. Shown only when the
 * plugin declares scopes or orphaned bindings remain.
 *
 * `refresh` changes when the other half of the consent surface saved: the
 * shared revision moved, so the view is read again (the draft stays).
 */
export function AccessScopesPane({
  pluginId,
  expected,
  refresh,
  onSaved,
}: {
  pluginId: string;
  /** The manifest declares scopes: a skeleton while loading. */
  expected: boolean;
  refresh: number;
  onSaved: () => void;
}) {
  const t = useTranslations("plugins");
  const locale = useLocale();
  const roles = useResource(() => listConductorRoles(), []);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [draft, setDraft] = useState<BindingDraft>(new Map());
  const [loadError, setLoadError] = useState<unknown>(undefined);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<unknown>(undefined);
  const [conflict, setConflict] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const dirtyRef = useRef(false);

  /** `keepDraft`: only the view is new, the operator's edits stay. */
  const load = useCallback(
    async (keepDraft = false): Promise<boolean> =>
      getPluginGrants(pluginId)
        .then((view) => {
          const next = loadedOf(view);
          setLoaded(next);
          if (next && !(keepDraft && dirtyRef.current)) {
            setDraft(draftOf(next.consent));
          }
          setLoadError(undefined);
          setLoading(false);
          return true;
        })
        .catch((cause: unknown) => {
          setLoadError(cause);
          setLoading(false);
          return false;
        }),
    [pluginId],
  );

  useEffect(() => {
    void load(refresh > 0);
  }, [load, refresh]);

  const groups: GroupList = roles.data
    ? roles.data.roles
    : roles.error !== undefined
      ? "failed"
      : null;

  const consent = loaded?.consent ?? null;
  const dirty = consent !== null && bindingsChanged(consent, draft);
  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);

  if (!loaded && loading) {
    return expected ? <Skeleton height={120} /> : null;
  }
  if (!loaded) {
    if (loadError === undefined || !expected) return null;
    return (
      <Pane title={t("access_scope.title")} pad={16}>
        <ErrorBlock
          error={loadError}
          what={t("access_scope.load_failed")}
          onRetry={() => void load()}
        />
      </Pane>
    );
  }
  if (!showsAccessScopes(loaded.consent)) return null;

  const { view } = loaded;
  const scopes = loaded.consent;
  const gate = accessSaveGate(view, scopes, draft);
  const editable = !saving && !scopes.unreadable;

  const change = (next: BindingDraft) => {
    setSaved(false);
    setDraft(next);
  };

  const save = async () => {
    if (gate.kind !== "save") return;
    setSaving(true);
    setSaved(false);
    setError(undefined);
    setConflict(false);
    await setPluginGrants(pluginId, accessScopesRequest(view, scopes, draft))
      .then((next) => {
        const fresh = loadedOf(next);
        setLoaded(fresh);
        if (fresh) setDraft(draftOf(fresh.consent));
        setSaved(true);
        setOpen(null);
        onSaved();
        return next;
      })
      .catch(async (cause: unknown) => {
        if (!isGrantsRevisionConflict(cause)) return setError(cause);
        // Changed elsewhere: show what is stored; the operator makes the
        // change again on it.
        if (await load()) {
          setConflict(true);
          onSaved();
        }
      });
    setSaving(false);
  };

  return (
    <div id="access" className="scroll-mt-24">
      <Pane
        title={t("access_scope.title")}
        description={t("access_scope.intro")}
        pad={16}
        gap={16}
      >
        <Stack>
          {scopes.unreadable && (
            <InlineNotice
              tone="warn"
              title={t("access_scope.unreadable_title")}
              actions={
                <Button size={32} onClick={() => void load()}>
                  {t("grant.reload")}
                </Button>
              }
            >
              {t("access_scope.unreadable_body")}
            </InlineNotice>
          )}
          {scopes.declared.length > 0 && (
            <TableScroll>
              <Table>
                <thead>
                  <tr>
                    <Th>{t("access_scope.column_scope")}</Th>
                    <Th>{t("access_scope.column_bound")}</Th>
                    <Th aria-label={t("access_scope.column_action")} />
                  </tr>
                </thead>
                <tbody>
                  {scopes.declared.map((scope) => {
                    const bound = draft.get(scope.id) ?? [];
                    const isOpen = open === scope.id;
                    return (
                      <Tr
                        key={scope.id}
                        selected={isOpen}
                        detail={
                          isOpen && editable ? (
                            <AddPrincipal
                              groups={groups}
                              bound={bound}
                              disabled={saving}
                              onAdd={(principal) =>
                                change(
                                  withPrincipal(draft, scope.id, principal),
                                )
                              }
                            />
                          ) : undefined
                        }
                      >
                        <Td strong className="align-top">
                          {localizedText(scope.label, locale) || scope.id}{" "}
                          <Code size={12}>{scope.id}</Code>
                          <span className="block max-w-[72ch] text-12 font-normal text-meta">
                            {localizedText(scope.reason, locale)}
                          </span>
                        </Td>
                        <Td className="align-top">
                          {scopes.unreadable ? (
                            <Hint>{t("access_scope.bound_unknown")}</Hint>
                          ) : bound.length === 0 ? (
                            <Hint>{t("access_scope.admins_only")}</Hint>
                          ) : (
                            <PrincipalList
                              principals={bound}
                              groups={groups}
                              disabled={saving}
                              onRemove={(principal) =>
                                change(
                                  withoutPrincipal(draft, scope.id, principal),
                                )
                              }
                            />
                          )}
                        </Td>
                        <Td align="right" className="align-top">
                          {editable && (
                            <TextLink
                              icon={isOpen ? undefined : "plus"}
                              onClick={() => setOpen(isOpen ? null : scope.id)}
                            >
                              {isOpen
                                ? t("access_scope.close")
                                : t("access_scope.add")}
                            </TextLink>
                          )}
                        </Td>
                      </Tr>
                    );
                  })}
                </tbody>
              </Table>
            </TableScroll>
          )}
          {scopes.orphaned.length > 0 && (
            <TableScroll>
              <Table>
                <thead>
                  <tr>
                    <Th>{t("access_scope.column_orphaned")}</Th>
                    <Th>{t("access_scope.column_bound")}</Th>
                    <Th>{t("access_scope.column_effect")}</Th>
                  </tr>
                </thead>
                <tbody>
                  {scopes.orphaned.map((entry) => (
                    <tr key={entry.scope}>
                      <Td strong className="align-top">
                        <Code size={12}>{entry.scope}</Code>
                        <span className="block">
                          <Status tone="warn" size={12}>
                            {t("grant.no_longer_requested")}
                          </Status>
                        </span>
                      </Td>
                      <Td className="align-top">
                        <PrincipalList
                          principals={entry.principals}
                          groups={groups}
                        />
                      </Td>
                      <Td className="align-top">
                        {t("access_scope.orphan_removed_by_save")}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </TableScroll>
          )}
          <Hint>{t("access_scope.admins_hint")}</Hint>
          <Row gap={12}>
            <Button
              variant="primary"
              size={32}
              loading={saving}
              disabled={gate.kind === "blocked"}
              onClick={() => void save()}
            >
              {t("access_scope.save")}
            </Button>
            {dirty && (
              <Button
                variant="ghost"
                size={32}
                disabled={saving}
                onClick={() => change(draftOf(scopes))}
              >
                {t("access_scope.discard")}
              </Button>
            )}
            {dirty ? (
              <Status tone="warn">{t("access_scope.unsaved")}</Status>
            ) : (
              <Hint>
                {saved ? t("grant.saved") : t("access_scope.save_hint")}
              </Hint>
            )}
            <TextLink href={GROUPS_HREF} icon="arrow-right">
              {t("access_scope.groups_manage")}
            </TextLink>
          </Row>
          {gate.kind === "blocked" && gate.reason === "revision_unreadable" && (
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
              {t("access_scope.conflict_body")}
            </InlineNotice>
          )}
          {error !== undefined && (
            <Stack gap={6}>
              <ErrorBlock error={error} what={t("access_scope.save_failed")} />
              {refusalDetail(error) && (
                <Hint>
                  {t("grant.server_message", {
                    message: refusalDetail(error) ?? "",
                  })}
                </Hint>
              )}
            </Stack>
          )}
        </Stack>
      </Pane>
    </div>
  );
}
