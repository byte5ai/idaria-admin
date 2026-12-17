"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  Button,
  DeviceCodeFlow,
  type DeviceCodeState,
  ErrorBlock,
  Hint,
  InlineNotice,
  Modal,
  Skeleton,
  Stack,
} from "@/components/ui";
import {
  pollProviderOAuth,
  type ProviderOAuthStart,
  startProviderOAuth,
} from "@/lib/core/api";

const DEFAULT_INTERVAL_SECONDS = 5;

type Phase =
  | { name: "starting" }
  | { name: "awaiting"; start: ProviderOAuthStart; run: number }
  | { name: "expired" }
  | { name: "failed"; cause?: unknown };

export function ChatgptConnectModal({
  providerId,
  onClose,
  onConnected,
}: {
  providerId: string;
  onClose: () => void;
  onConnected: () => void;
}) {
  const t = useTranslations("system_llm");
  const [phase, setPhase] = useState<Phase>({ name: "starting" });
  const active = useRef(true);
  const run = useRef(0);
  const pollFailure = useRef<unknown>(undefined);

  const start = useCallback(async () => {
    run.current += 1;
    const current = run.current;
    await startProviderOAuth(providerId)
      .then((start) => {
        if (active.current) setPhase({ name: "awaiting", start, run: current });
        return start;
      })
      .catch((cause: unknown) => {
        if (active.current) setPhase({ name: "failed", cause });
      });
  }, [providerId]);

  useEffect(() => {
    active.current = true;
    void start();
    return () => {
      active.current = false;
    };
  }, [start]);

  const retry = () => {
    setPhase({ name: "starting" });
    void start();
  };

  const poll = async (): Promise<DeviceCodeState> => {
    if (phase.name !== "awaiting") return "failed";
    pollFailure.current = undefined;
    const { status } = await pollProviderOAuth(phase.start.flowId).catch(
      (cause: unknown) => {
        // Shown with the failure, e.g. tokens that could not be stored.
        pollFailure.current = cause;
        throw cause;
      },
    );
    if (status === "complete") return "success";
    if (status === "expired") return "expired";
    return status === "error" ? "failed" : "running";
  };

  const settle = (state: DeviceCodeState) => {
    if (state === "success") onConnected();
    else if (state === "expired") setPhase({ name: "expired" });
    else setPhase({ name: "failed", cause: pollFailure.current });
  };

  return (
    <Modal
      open
      onClose={onClose}
      width={520}
      title={t("oauth.title")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("oauth.cancel")}
          </Button>
          {(phase.name === "expired" || phase.name === "failed") && (
            <Button variant="primary" onClick={retry}>
              {t("oauth.retry")}
            </Button>
          )}
        </>
      }
    >
      <Stack>
        <InlineNotice tone="warn" title={t("oauth.notice_title")}>
          {t("oauth.notice_body")}
        </InlineNotice>
        {phase.name === "starting" && (
          <Stack gap={8} aria-busy="true">
            <Skeleton height={36} width="60%" />
            <Hint>{t("oauth.starting")}</Hint>
          </Stack>
        )}
        {phase.name === "awaiting" && (
          <DeviceCodeFlow
            key={phase.run}
            message={t("oauth.message")}
            code={phase.start.userCode}
            verificationUrl={phase.start.verificationUri}
            verificationLabel={t("oauth.open_link")}
            pollIntervalMs={
              (phase.start.interval || DEFAULT_INTERVAL_SECONDS) * 1000
            }
            onPoll={poll}
            onSettled={settle}
            footnote={t("oauth.waiting")}
          />
        )}
        {phase.name === "expired" && <ErrorBlock what={t("oauth.expired")} />}
        {phase.name === "failed" && (
          <ErrorBlock error={phase.cause} what={t("oauth.failed")} />
        )}
      </Stack>
    </Modal>
  );
}
