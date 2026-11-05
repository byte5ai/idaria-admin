"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";

import {
  Button,
  Checkbox,
  Fact,
  FactGrid,
  Hint,
  InlineNotice,
  Modal,
  Mono,
  Pre,
  Stack,
  Status,
} from "@/components/ui";
import { installBuilderDraft } from "@/lib/core/api";
import type { InstallFailureReason, ToolSpec } from "@/lib/core/builder-types";

import { useWorkspace } from "./workspace-context";

type Failure = {
  reason: InstallFailureReason;
  code: string;
  message: string;
  details?: unknown;
};

type Phase =
  | { kind: "idle" }
  | { kind: "publishing" }
  | { kind: "failed"; failure: Failure }
  | { kind: "published"; id: string; version: string };

function bumpPatch(version: string): string | null {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-[A-Za-z0-9.-]+)?$/.exec(version);
  if (!match) return null;
  const [, major, minor, patch] = match;
  return `${major}.${minor}.${Number(patch) + 1}`;
}

function detailRows(failure: Failure): {
  title: "typescript" | "codegen";
  rows: string[];
} | null {
  const details = failure.details;
  if (!details || typeof details !== "object") return null;
  if (failure.reason === "build_failed") {
    const { errors } = details as { errors?: unknown };
    if (!Array.isArray(errors) || errors.length === 0) return null;
    return {
      title: "typescript",
      rows: errors.slice(0, 10).map((raw) => {
        const row = raw as {
          path?: string;
          line?: number;
          col?: number;
          code?: string;
          message?: string;
        };
        return `${row.path ?? "?"}:${row.line ?? "?"}:${row.col ?? "?"} ${row.code ?? ""} ${row.message ?? ""}`;
      }),
    };
  }
  if (failure.reason === "codegen_failed") {
    const { issues } = details as { issues?: unknown };
    if (!Array.isArray(issues) || issues.length === 0) return null;
    return {
      title: "codegen",
      rows: issues.map((raw) => {
        const row = raw as { code?: string; detail?: string };
        return `${row.code ?? "?"} ${row.detail ?? ""}`;
      }),
    };
  }
  return null;
}

function SummaryBlock({
  title,
  empty,
  children,
}: {
  title: ReactNode;
  empty?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-8 border-t border-t-line pt-14">
      <span className="text-13 font-medium text-meta">{title}</span>
      {children ?? <Hint>{empty}</Hint>}
    </div>
  );
}

function ToolSummary({ tool }: { tool: ToolSpec }) {
  const t = useTranslations("builder");
  return (
    <div className="flex flex-col gap-2">
      <Mono size={13} color="ink">
        {tool.id}
      </Mono>
      <Hint>{tool.description}</Hint>
      {tool.input && (
        <details>
          <summary className="cursor-pointer text-13 text-meta">
            {t("publish.input_schema")}
          </summary>
          <div className="mt-8">
            <Pre>{JSON.stringify(tool.input, null, 2)}</Pre>
          </div>
        </details>
      )}
    </div>
  );
}

export function PublishModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("builder");
  const router = useRouter();
  const { draft, patchSpec } = useWorkspace();
  const { spec } = draft;
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [acknowledged, setAcknowledged] = useState(false);
  const busy = phase.kind === "publishing";
  const skillPrompt = draft.slots["skill-prompt"];

  const close = () => {
    setPhase({ kind: "idle" });
    setAcknowledged(false);
    onClose();
  };

  const publish = async () => {
    setPhase({ kind: "publishing" });
    await installBuilderDraft(draft.id)
      .then((result) => {
        if (result.ok) {
          setPhase({
            kind: "published",
            id: result.publishedAgentId,
            version: result.version,
          });
          window.setTimeout(() => {
            router.push(
              `/capabilities/plugins?highlight=${encodeURIComponent(result.publishedAgentId)}`,
            );
          }, 600);
        } else {
          setPhase({ kind: "failed", failure: result });
        }
        return result;
      })
      .catch((cause: unknown) =>
        setPhase({
          kind: "failed",
          failure: {
            reason: "ingest_failed",
            code: "builder.transport_error",
            message: cause instanceof Error ? cause.message : String(cause),
          },
        }),
      );
  };

  const bumpAndPublish = async (next: string) => {
    setPhase({ kind: "publishing" });
    await patchSpec([{ op: "replace", path: "/version", value: next }])
      .then(() => publish())
      .catch((cause: unknown) =>
        setPhase({
          kind: "failed",
          failure: {
            reason: "conflict",
            code: "builder.bump_patch_failed",
            message: cause instanceof Error ? cause.message : String(cause),
          },
        }),
      );
  };

  let notice: ReactNode = null;
  if (phase.kind === "published") {
    notice = (
      <Status tone="ok">
        {t("publish.success", { id: phase.id, version: phase.version })}
      </Status>
    );
  } else if (phase.kind === "failed") {
    const { failure } = phase;
    const coreIncompatible = failure.code === "package.incompatible_core";
    const key = coreIncompatible ? "incompatible_core" : failure.reason;
    const duplicate =
      failure.reason === "conflict" &&
      failure.code.includes("duplicate_version");
    const bumped = duplicate ? bumpPatch(spec.version) : null;
    const details = detailRows(failure);
    notice = (
      <InlineNotice
        tone="down"
        title={t(`publish_failure.${key}_title`)}
        actions={
          <>
            {bumped && (
              <Button
                size={32}
                variant="primary"
                onClick={() => void bumpAndPublish(bumped)}
              >
                {t("publish.bump", { current: spec.version, next: bumped })}
              </Button>
            )}
            <Button size={32} onClick={() => void publish()}>
              {t("button.retry")}
            </Button>
          </>
        }
      >
        <Stack gap={6}>
          <Mono size={12} color="meta">
            {failure.code}
          </Mono>
          <span>{failure.message}</span>
          {duplicate && !bumped && (
            <span>{t("publish.bump_invalid", { version: spec.version })}</span>
          )}
          <span>{t(`publish_failure.${key}_hint`)}</span>
          {details && (
            <details>
              <summary className="cursor-pointer text-13 text-meta">
                {t(`publish.details_${details.title}`, {
                  count: details.rows.length,
                })}
              </summary>
              <div className="mt-8">
                <Pre>{details.rows.join("\n")}</Pre>
              </div>
            </details>
          )}
        </Stack>
      </InlineNotice>
    );
  }

  return (
    <Modal
      open={open}
      onClose={busy ? undefined : close}
      title={t("publish.title")}
      tone="warn"
      description={t("publish.description", {
        id: spec.id,
        version: spec.version,
      })}
      width={640}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={close}>
            {t("button.back")}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!acknowledged || phase.kind === "published"}
            onClick={() => void publish()}
          >
            {t("button.publish")}
          </Button>
        </>
      }
    >
      <Stack gap={14}>
        {notice}
        <FactGrid columns={3}>
          <Fact label={t("publish.id")}>
            <Mono size={13}>{spec.id}</Mono>
          </Fact>
          <Fact label={t("publish.name")}>{spec.name}</Fact>
          <Fact label={t("publish.version")}>
            <Mono size={13}>{spec.version}</Mono>
          </Fact>
          <Fact label={t("publish.category")}>{spec.category}</Fact>
          <Fact label={t("publish.domain")}>
            <Mono size={13}>{spec.domain}</Mono>
          </Fact>
          <Fact label={t("publish.template")}>
            <Mono size={13}>{spec.template ?? "agent-integration"}</Mono>
          </Fact>
        </FactGrid>
        {spec.description && <Hint>{spec.description}</Hint>}
        <SummaryBlock title={t("publish.skill")}>
          <span className="text-14 text-text">
            {[spec.skill.role, spec.skill.tonality].filter(Boolean).join(" · ")}
          </span>
          {skillPrompt ? (
            <details>
              <summary className="cursor-pointer text-13 text-meta">
                {t("publish.skill_prompt", { count: skillPrompt.length })}
              </summary>
              <div className="mt-8">
                <Pre>{skillPrompt}</Pre>
              </div>
            </details>
          ) : (
            <Hint>{t("publish.no_skill_prompt")}</Hint>
          )}
        </SummaryBlock>
        <SummaryBlock
          title={t("publish.tools", { count: spec.tools.length })}
          empty={t("publish.no_tools")}
        >
          {spec.tools.length > 0
            ? spec.tools.map((tool) => (
                <ToolSummary key={tool.id} tool={tool} />
              ))
            : undefined}
        </SummaryBlock>
        <SummaryBlock
          title={t("publish.dependencies")}
          empty={t("publish.no_dependencies")}
        >
          {spec.depends_on.length > 0
            ? spec.depends_on.map((item) => (
                <Mono key={item} size={13} color="text">
                  {item}
                </Mono>
              ))
            : undefined}
        </SummaryBlock>
        <SummaryBlock
          title={t("publish.network")}
          empty={t("publish.no_network")}
        >
          {spec.network.outbound.length > 0
            ? spec.network.outbound.map((host) => (
                <Mono key={host} size={13} color="text">
                  {host}
                </Mono>
              ))
            : undefined}
        </SummaryBlock>
        <SummaryBlock
          title={t("publish.setup_fields")}
          empty={t("publish.no_setup_fields")}
        >
          {spec.setup_fields.length > 0
            ? spec.setup_fields.map((field) => (
                <span key={field.key} className="text-13 text-text">
                  <Mono size={13} color="text">
                    {field.key}
                  </Mono>{" "}
                  {field.type ?? "string"}
                  {field.required ? ` · ${t("publish.required")}` : ""}
                </span>
              ))
            : undefined}
        </SummaryBlock>
        <Checkbox
          label={t("publish.acknowledge")}
          checked={acknowledged}
          disabled={busy || phase.kind === "published"}
          onChange={(event) => setAcknowledged(event.target.checked)}
        />
      </Stack>
    </Modal>
  );
}
