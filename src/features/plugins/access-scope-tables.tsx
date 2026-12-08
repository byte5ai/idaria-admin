"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId } from "react";

import {
  Code,
  Hint,
  Status,
  Table,
  TableScroll,
  Td,
  TextLink,
  Th,
  Tr,
} from "@/components/ui";

import {
  AddPrincipal,
  type GroupList,
  PrincipalList,
} from "./access-scope-principals";
import {
  type AccessScopeConsent,
  type BindingDraft,
  type DeclaredScope,
  isLocked,
  localizedText,
  type ScopeBindings,
  withoutPrincipal,
  withPrincipal,
} from "./access-scopes";

function ScopeRow({
  scope,
  consent,
  draft,
  groups,
  open,
  saving,
  onToggle,
  onChange,
}: {
  scope: DeclaredScope;
  consent: AccessScopeConsent;
  draft: BindingDraft;
  groups: GroupList;
  open: boolean;
  saving: boolean;
  onToggle: () => void;
  onChange: (next: BindingDraft) => void;
}) {
  const t = useTranslations("plugins");
  const locale = useLocale();
  const detailId = useId();
  const bound = draft.get(scope.id) ?? [];
  const editable = !saving && !isLocked(consent);
  return (
    <Tr
      selected={open}
      detail={
        open && editable ? (
          <div id={detailId}>
            <AddPrincipal
              groups={groups}
              bound={bound}
              disabled={saving}
              onAdd={(principal) =>
                onChange(withPrincipal(draft, scope.id, principal))
              }
            />
          </div>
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
        {consent.unreadable ? (
          <Hint>{t("access_scope.bound_unknown")}</Hint>
        ) : bound.length === 0 ? (
          <Hint>{t("access_scope.admins_only")}</Hint>
        ) : (
          <PrincipalList
            principals={bound}
            groups={groups}
            disabled={saving}
            onRemove={(principal) =>
              onChange(withoutPrincipal(draft, scope.id, principal))
            }
          />
        )}
      </Td>
      <Td align="right" className="align-top">
        {editable && (
          <TextLink
            icon={open ? undefined : "plus"}
            aria-expanded={open}
            aria-controls={open ? detailId : undefined}
            onClick={onToggle}
          >
            {open ? t("access_scope.close") : t("access_scope.add")}
          </TextLink>
        )}
      </Td>
    </Tr>
  );
}

/** One row per declared scope; adding opens under the row. */
export function ScopeTable({
  consent,
  draft,
  groups,
  open,
  saving,
  onOpen,
  onChange,
}: {
  consent: AccessScopeConsent;
  draft: BindingDraft;
  groups: GroupList;
  /** The scope whose add row is open. */
  open: string | null;
  saving: boolean;
  onOpen: (scope: string | null) => void;
  onChange: (next: BindingDraft) => void;
}) {
  const t = useTranslations("plugins");
  return (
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
          {consent.declared.map((scope) => (
            <ScopeRow
              key={scope.id}
              scope={scope}
              consent={consent}
              draft={draft}
              groups={groups}
              open={open === scope.id}
              saving={saving}
              onToggle={() => onOpen(open === scope.id ? null : scope.id)}
              onChange={onChange}
            />
          ))}
        </tbody>
      </Table>
    </TableScroll>
  );
}

/** Bindings whose scope the plugin no longer declares. Read only. */
export function OrphanTable({
  orphaned,
  groups,
}: {
  orphaned: readonly ScopeBindings[];
  groups: GroupList;
}) {
  const t = useTranslations("plugins");
  return (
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
          {orphaned.map((entry) => (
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
                <PrincipalList principals={entry.principals} groups={groups} />
              </Td>
              <Td className="align-top">
                {t("access_scope.orphan_removed_by_save")}
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </TableScroll>
  );
}
