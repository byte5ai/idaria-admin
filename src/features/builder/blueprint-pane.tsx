"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";

import {
  AgentDot,
  Button,
  ErrorBlock,
  Hint,
  Mono,
  Status,
  TextLink,
} from "@/components/ui";

import { CredentialFields } from "./credential-fields";
import { useShell } from "./shell-context";
import { smokeToolOutcome } from "./smoke-summary";
import { SmokeToolStatus } from "./smoke-tool-status";
import { useWorkspace } from "./workspace-context";

function Block({
  title,
  action,
  children,
  last,
}: {
  title: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  last?: boolean;
}) {
  return (
    <div
      className={`flex flex-col gap-10 px-20 py-18 ${last ? "" : "border-b border-b-line"}`}
    >
      <div className="flex items-center justify-between gap-8">
        <span className="text-13 font-medium text-meta">{title}</span>
        {action}
      </div>
      {children}
    </div>
  );
}

export function BlueprintPane({ showingPreview }: { showingPreview: boolean }) {
  const t = useTranslations("builder");
  const { draft, smoke, readOnly } = useWorkspace();
  const { turn, secrets, openSection, showChat, showPreview } = useShell();
  const { spec } = draft;
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(undefined);

  const required = spec.setup_fields.filter((field) => field.required);
  const missing = required.filter((field) => !secrets.keys.includes(field.key));
  const results = new Map(
    (smoke?.results ?? []).map((result) => [result.toolId, result]),
  );

  const save = async () => {
    setSaving(true);
    setError(undefined);
    await secrets
      .save(values)
      .then(() => setValues({}))
      .catch((cause: unknown) => setError(cause))
      .finally(() => setSaving(false));
  };

  return (
    <section
      aria-label={t("blueprint.title")}
      className="glass-lit overflow-hidden rounded-panel border border-line shadow-lit"
    >
      <div className="flex items-center justify-between gap-8 border-b border-b-line px-20 py-16">
        <h2 className="m-0 text-16 font-medium text-ink">
          {t("blueprint.title")}
        </h2>
        {turn.inflight ? (
          <AgentDot size={18} label={t(`turn_status.${turn.status}`)} />
        ) : (
          <span className="text-12 text-meta">{t("blueprint.growing")}</span>
        )}
      </div>
      <Block title={t("blueprint.what")}>
        {spec.name && <span className="text-15 text-ink">{spec.name}</span>}
        <p className="m-0 text-15 leading-[1.55] text-ink">
          {spec.description || (
            <span className="text-meta">{t("blueprint.what_empty")}</span>
          )}
        </p>
        {(spec.description || spec.tools.length > 0) && (
          <Hint>
            {spec.tools.length > 0
              ? t("blueprint.ready_tools", { count: spec.tools.length })
              : t("blueprint.ready_chat")}
          </Hint>
        )}
      </Block>
      <Block
        title={t("blueprint.tools", { count: spec.tools.length })}
        action={
          <TextLink onClick={() => openSection("tools")}>
            {t("button.edit")}
          </TextLink>
        }
      >
        {spec.tools.length === 0 ? (
          <Hint>{t("blueprint.tools_empty")}</Hint>
        ) : (
          <div className="flex min-w-0 flex-col gap-0">
            {spec.tools.map((tool) => {
              const result = results.get(tool.id);
              const outcome = result && smokeToolOutcome(result.status);
              return (
                <div
                  key={tool.id}
                  className="flex flex-col gap-4 border-b border-b-line px-0 py-8 last:border-b-0"
                >
                  <div className="flex items-center justify-between gap-10">
                    <Mono size={13} color="ink" className="min-w-0 truncate">
                      {tool.id}
                    </Mono>
                    {result ? (
                      <SmokeToolStatus result={result} />
                    ) : (
                      <Status tone="rest">
                        {t("blueprint.tool_untested")}
                      </Status>
                    )}
                  </div>
                  {tool.description && (
                    <span className="text-13 text-meta">
                      {tool.description}
                    </span>
                  )}
                  {outcome === "failed" && result?.errorMessage && (
                    <span className="text-13 text-text">
                      {result.errorMessage}
                    </span>
                  )}
                  {(outcome === "auth_rejected" || outcome === "skipped") && (
                    <span className="text-13 text-text">
                      {t(`smoke_tool.${outcome}_detail`)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Block>
      <Block title={t("blueprint.access")}>
        {spec.setup_fields.length === 0 && spec.depends_on.length === 0 ? (
          <Hint>{t("blueprint.access_empty")}</Hint>
        ) : (
          <div className="flex min-w-0 flex-col gap-10">
            {spec.depends_on.map((dependency) => (
              <Mono key={dependency} size={13} color="ink">
                {dependency}
              </Mono>
            ))}
            {spec.setup_fields.length > 0 && (
              <>
                <div className="flex items-center justify-between gap-10">
                  <span className="text-15 text-ink">
                    {t("blueprint.test_access")}
                  </span>
                  {missing.length > 0 ? (
                    <Status tone="warn">{t("blueprint.access_missing")}</Status>
                  ) : (
                    <Status tone="ok">{t("blueprint.access_ok")}</Status>
                  )}
                </div>
                <CredentialFields
                  fields={spec.setup_fields}
                  buffered={secrets.keys}
                  values={values}
                  disabled={saving || readOnly}
                  onChange={(key, value) =>
                    setValues((current) => ({ ...current, [key]: value }))
                  }
                />
                <Hint>{t("blueprint.access_hint")}</Hint>
                {Boolean(error) && <ErrorBlock error={error} />}
                <Button
                  size={32}
                  loading={saving}
                  disabled={readOnly || Object.values(values).every((v) => !v)}
                  onClick={() => void save()}
                >
                  {t("button.save_test_access")}
                </Button>
              </>
            )}
          </div>
        )}
      </Block>
      <div className="px-20 py-18">
        <Button
          icon="chat"
          onClick={() => (showingPreview ? showChat() : showPreview())}
        >
          {showingPreview ? t("button.back_to_chat") : t("button.try_preview")}
        </Button>
      </div>
    </section>
  );
}
