"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";

import { Hint, Icon, Menu, Segmented } from "@/components/ui";

import type { ViewMode } from "./shell-context";
import { useShell } from "./shell-context";
import { useDraftExport } from "./use-draft-export";
import { useWorkspace } from "./workspace-context";

export function WorkspaceHeader({
  onModeChange,
  modeLocked,
  onOpenSettings,
  onToggleAutoFix,
}: {
  onModeChange: (mode: ViewMode) => void;
  modeLocked: boolean;
  onOpenSettings: () => void;
  onToggleAutoFix: () => void;
}) {
  const t = useTranslations("builder");
  const { draft } = useWorkspace();
  const { mode, openSection } = useShell();
  const exporter = useDraftExport(draft.id);
  const published = draft.status === "published";
  const autoFix = draft.spec.builder_settings?.auto_fix_enabled ?? false;

  return (
    <header className="flex flex-wrap items-center gap-14">
      <Link
        href="/capabilities/builder"
        className="inline-flex items-center gap-6 text-13 text-meta no-underline"
      >
        <Icon name="chevron-left" size={13} className="text-meta" />
        {t("breadcrumb.builder")}
      </Link>
      <span className="text-24 font-light tracking-[-0.4px] text-ink">
        {draft.name}
      </span>
      <span className="text-13 font-normal whitespace-nowrap text-text">
        {t(`status.${draft.status}`)}
      </span>
      <span className="flex-1" />
      {exporter.busy && <Hint>{t("export.preparing")}</Hint>}
      {Boolean(exporter.error) && (
        <span className="text-13 text-status-danger">{t("export.failed")}</span>
      )}
      <Segmented
        aria-label={t("mode.label")}
        value={mode}
        onChange={onModeChange}
        options={[
          { value: "simple", label: t("mode.simple"), disabled: modeLocked },
          {
            value: "extended",
            label: t("mode.extended"),
            disabled: modeLocked,
          },
        ]}
      />
      <Menu
        label={t("menu.label")}
        items={[
          {
            label: t("menu.versions"),
            onSelect: () => openSection("versions"),
          },
          {
            label: t("export.plugin"),
            icon: "download",
            disabled: !published || exporter.busy,
            onSelect: () => void exporter.run("plugin"),
          },
          {
            label: t("export.bundle"),
            icon: "download",
            disabled: !published || exporter.busy,
            onSelect: () => void exporter.run("bundle"),
          },
          { label: t("menu.models"), onSelect: onOpenSettings },
          {
            label: autoFix ? t("menu.auto_fix_off") : t("menu.auto_fix_on"),
            onSelect: onToggleAutoFix,
          },
        ]}
      />
    </header>
  );
}
