"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect } from "react";

import { Mono, Switch, TextLink } from "@/components/ui";
import { cn } from "@/lib/cn";

import { AutoFixNotice } from "./auto-fix-notice";
import { BuildStatusBar } from "./build-status-bar";
import { BuilderChatPane } from "./builder-chat-pane";
import { OverviewSection } from "./editor/overview-section";
import { PersonaSection } from "./editor/persona-section";
import { SkillsSection } from "./editor/skills-section";
import { SlotsSection } from "./editor/slots-section";
import { SpecSection } from "./editor/spec-section";
import { ToolsSection } from "./editor/tools-section";
import { UiSurfacesSection } from "./editor/ui-surfaces-section";
import { VersionsSection } from "./editor/versions-section";
import { PreviewChatPane } from "./preview-chat-pane";
import { useShell } from "./shell-context";
import { useWorkspace } from "./workspace-context";

export const SECTIONS = [
  "overview",
  "spec",
  "tools",
  "slots",
  "persona",
  "skills",
  "ui",
  "versions",
  "chat",
  "preview",
] as const;
export type Section = (typeof SECTIONS)[number];

export const SECTION_STORAGE_KEY = "builder-section";

function SectionBody({ section }: { section: Section }) {
  switch (section) {
    case "spec":
      return <SpecSection />;
    case "tools":
      return <ToolsSection />;
    case "slots":
      return <SlotsSection />;
    case "persona":
      return <PersonaSection />;
    case "skills":
      return <SkillsSection />;
    case "ui":
      return <UiSurfacesSection />;
    case "versions":
      return <VersionsSection />;
    case "chat":
      return <BuilderChatPane />;
    case "preview":
      return <PreviewChatPane />;
    default:
      return <OverviewSection />;
  }
}

export function ExtendedWorkspace({
  section,
  onOpenSettings,
  onToggleAutoFix,
}: {
  section: Section;
  onOpenSettings: () => void;
  onToggleAutoFix: () => void;
}) {
  const t = useTranslations("builder");
  const { draft, readOnly } = useWorkspace();
  const { missingSlots, missingCredentials } = useShell();

  useEffect(() => {
    try {
      window.localStorage.setItem(SECTION_STORAGE_KEY, section);
    } catch {
      // Private mode: the choice simply is not remembered.
    }
  }, [section]);

  const counters: Partial<Record<Section, { text: string; warn?: boolean }>> = {
    tools: { text: String(draft.spec.tools.length) },
    ...(missingSlots > 0
      ? {
          slots: {
            text: t("section.missing", { count: missingSlots }),
            warn: true,
          },
        }
      : {}),
    ...(missingCredentials.length > 0
      ? {
          preview: {
            text: t("section.missing", { count: missingCredentials.length }),
            warn: true,
          },
        }
      : {}),
  };

  return (
    <>
      <AutoFixNotice />
      <div className="grid grid-cols-[200px_minmax(0,1fr)] items-start gap-16 max-lg:grid-cols-1">
        <nav aria-label={t("section.label")} className="flex flex-col gap-2">
          {SECTIONS.map((value) => {
            const active = value === section;
            const counter = counters[value];
            return (
              <Link
                key={value}
                href={`?section=${value}`}
                scroll={false}
                aria-current={active ? "page" : "false"}
                className={cn(
                  "box-content flex h-34 items-center justify-between rounded-menu border px-10 py-0 text-14 no-underline",
                  active
                    ? "border-line bg-lit font-medium text-ink"
                    : "border-transparent bg-transparent font-normal text-text",
                )}
              >
                <span>{t(`section.${value}`)}</span>
                {counter && (
                  <span
                    className={cn(
                      "text-12",
                      counter.warn ? "text-status-warning" : "text-meta",
                    )}
                  >
                    {counter.text}
                  </span>
                )}
              </Link>
            );
          })}
          <div className="mt-16 flex flex-col gap-8 border-t border-t-line pt-14">
            <span className="text-13 leading-[1.45] text-meta">
              {t("section.codegen")}{" "}
              <Mono size={12} color="text">
                {draft.codegenModel}
              </Mono>
            </span>
            <span className="text-13 leading-[1.45] text-meta">
              {t("section.preview_model")}{" "}
              <Mono size={12} color="text">
                {draft.previewModel}
              </Mono>
            </span>
            <span className="text-13 leading-[1.45] text-meta">
              {t("section.short_id")}{" "}
              <Mono size={12} color="text">
                {draft.id.slice(0, 8)}
              </Mono>
            </span>
            <Switch
              aria-label={t("section.auto_fix")}
              label={t("section.auto_fix")}
              checked={draft.spec.builder_settings?.auto_fix_enabled ?? false}
              disabled={readOnly}
              onChange={onToggleAutoFix}
            />
            <TextLink onClick={onOpenSettings}>
              {t("section.change_models")}
            </TextLink>
          </div>
        </nav>
        <div className="flex min-w-0 flex-col gap-16">
          <SectionBody section={section} />
        </div>
      </div>
      <BuildStatusBar />
      <span className="text-13 leading-[1.45] text-meta">
        {t("section.note")}
      </span>
    </>
  );
}
