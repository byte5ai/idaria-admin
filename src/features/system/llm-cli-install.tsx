"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import {
  Button,
  Code,
  ErrorBlock,
  Hint,
  ProgressBeam,
  Stack,
} from "@/components/ui";
import {
  ApiError,
  type CliBackendStatus,
  getCliInstallStatus,
  startCliInstall,
} from "@/lib/core/api";

const POLL_MS = 3_000;
const MAX_POLL_FAILURES = 5;

const PACKAGES: Record<string, string> = {
  claude: "@anthropic-ai/claude-code",
  codex: "@openai/codex",
  gemini: "@google/gemini-cli",
};

type Phase =
  | { name: "idle" }
  | { name: "starting" }
  | { name: "running" }
  | { name: "failed"; code?: string; detail?: string; conflict?: boolean };

export function ManualSteps({
  backend,
  toolsDir,
}: {
  backend: CliBackendStatus;
  toolsDir: string;
}) {
  const t = useTranslations("system_llm");
  return (
    <ol className="m-0 flex list-decimal flex-col gap-6 pl-18 text-13 leading-[1.45] text-meta">
      <li>
        {t("install.step_install")}{" "}
        <Code color="text">{`npm install -g ${PACKAGES[backend.id] ?? backend.bin} --prefix ${toolsDir}`}</Code>
      </li>
      <li>
        {t("install.step_login")}{" "}
        <Code color="text">{`${backend.bin} auth login`}</Code>
      </li>
      <li>{t("install.step_recheck")}</li>
    </ol>
  );
}

function joinDetail(detail?: string, logTail?: string): string | undefined {
  if (detail && logTail) {
    return detail === logTail ? detail : `${detail}\n\n${logTail}`;
  }
  return detail ?? logTail;
}

export function CliInstall({
  backend,
  toolsDir,
  onChanged,
}: {
  backend: CliBackendStatus;
  toolsDir: string;
  onChanged: () => void;
}) {
  const t = useTranslations("system_llm");
  const [phase, setPhase] = useState<Phase>({ name: "idle" });
  const running = phase.name === "running";

  useEffect(() => {
    if (!running) return undefined;
    let failures = 0;
    const timer = setInterval(() => {
      void getCliInstallStatus(backend.id)
        .then((status) => {
          failures = 0;
          if (status.status === "succeeded") {
            clearInterval(timer);
            onChanged();
          } else if (status.status === "failed") {
            clearInterval(timer);
            setPhase({
              name: "failed",
              code: status.code,
              detail: joinDetail(status.error, status.logTail),
            });
          } else if (status.status === "idle") {
            // Backend restarted mid-install: offer the button again.
            clearInterval(timer);
            setPhase({ name: "idle" });
          }
          return status;
        })
        .catch(() => {
          failures += 1;
          if (failures >= MAX_POLL_FAILURES) {
            clearInterval(timer);
            setPhase({ name: "failed" });
          }
        });
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [running, backend.id, onChanged]);

  const install = async () => {
    setPhase({ name: "starting" });
    await startCliInstall(backend.id)
      .then((result) => {
        if (result.alreadyInstalled) {
          onChanged();
          setPhase({ name: "idle" });
        } else {
          setPhase({ name: "running" });
        }
        return result;
      })
      .catch((cause: unknown) => {
        setPhase({
          name: "failed",
          conflict: cause instanceof ApiError && cause.status === 409,
          detail: cause instanceof Error ? cause.message : String(cause),
        });
      });
  };

  const failedError =
    phase.name === "failed" && phase.code
      ? new ApiError(500, "", JSON.stringify({ code: phase.code }))
      : undefined;

  return (
    <Stack gap={10}>
      <Hint>{t("install.auto_intro")}</Hint>
      {(phase.name === "idle" || phase.name === "failed") && (
        <Button
          variant="primary"
          size={32}
          className="self-start"
          onClick={() => void install()}
        >
          {phase.name === "failed" ? t("install.retry") : t("install.button")}
        </Button>
      )}
      {(phase.name === "starting" || running) && (
        <Stack gap={6}>
          <ProgressBeam label={t("install.running")} />
          <Hint>{t("install.running")}</Hint>
        </Stack>
      )}
      {phase.name === "failed" && (
        <ErrorBlock
          error={failedError}
          what={
            phase.conflict
              ? t("install.conflict")
              : failedError
                ? undefined
                : t("install.failed")
          }
          details={phase.detail}
        />
      )}
      <details>
        <summary className="cursor-pointer text-13 text-meta">
          {t("install.manual_summary")}
        </summary>
        <div className="mt-8">
          <ManualSteps backend={backend} toolsDir={toolsDir} />
        </div>
      </details>
    </Stack>
  );
}
