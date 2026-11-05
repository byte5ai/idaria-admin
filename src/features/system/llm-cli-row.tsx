"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  Button,
  Code,
  ErrorBlock,
  Field,
  Hint,
  Monogram,
  Row,
  Stack,
  Status,
  type StatusTone,
  TextInput,
  TextLink,
} from "@/components/ui";
import {
  cancelCliLogin,
  type CliBackendStatus,
  type CliCodeResult,
  cliLogout,
  getCliBackends,
  getCliLoginStatus,
  startCliLogin,
  submitCliLoginCode,
} from "@/lib/core/api";
import { deriveInitials } from "@/lib/core/plugin-initials";

import { CliInstall, ManualSteps } from "./llm-cli-install";

/** 100 × 3 s = 5 min, the server's session lifetime. */
const POLL_TRIES = 100;
const POLL_MS = 3_000;
const PENDING_TRIES = 8;

type Login =
  | { phase: "idle" }
  | { phase: "starting" }
  | { phase: "awaiting"; sessionId: string; url: string }
  | { phase: "submitting"; sessionId: string; url: string }
  | { phase: "polling"; sessionId: string; url: string }
  // With a session id the code field stays usable, without it only retry.
  | { phase: "error"; message: string; sessionId?: string; url?: string };

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function useCliStatus(backend: CliBackendStatus): {
  tone: StatusTone;
  label: string;
  line: string;
} {
  const t = useTranslations("system_llm");
  if (!backend.installed) {
    return {
      tone: "rest",
      label: t("cli.badge_missing"),
      line: t("cli.line_missing"),
    };
  }
  if (backend.loggedIn === "yes") {
    return {
      tone: "ok",
      label: t("cli.badge_signed_in"),
      line: backend.account
        ? t("cli.line_signed_in_as", { account: backend.account })
        : t("cli.line_signed_in"),
    };
  }
  if (backend.loggedIn === "no") {
    return {
      tone: "warn",
      label: t("cli.badge_needs_login"),
      line: t("cli.line_not_signed_in"),
    };
  }
  return {
    tone: "neutral",
    label: t("cli.badge_installed"),
    line: t("cli.line_unknown"),
  };
}

function CodeForm({
  code,
  onCode,
  onSubmit,
  busy,
  submitVariant,
}: {
  code: string;
  onCode: (value: string) => void;
  onSubmit: () => void;
  busy: boolean;
  submitVariant: "primary" | "secondary";
}) {
  const t = useTranslations("system_llm");
  return (
    <Row gap={8} align="end">
      <Field label={t("cli.code_label")}>
        <TextInput
          mono
          className="w-300"
          value={code}
          placeholder={t("cli.code_placeholder")}
          onChange={(event) => onCode(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") onSubmit();
          }}
        />
      </Field>
      <Button
        variant={submitVariant}
        loading={busy}
        disabled={code.trim().length === 0}
        onClick={onSubmit}
      >
        {busy ? t("cli.submitting") : t("cli.submit")}
      </Button>
    </Row>
  );
}

export function CliRow({
  backend,
  toolsDir,
  onChanged,
}: {
  backend: CliBackendStatus;
  toolsDir: string;
  onChanged: () => void;
}) {
  const t = useTranslations("system_llm");
  const [login, setLogin] = useState<Login>({ phase: "idle" });
  const [code, setCode] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<unknown>(undefined);
  const pollToken = useRef(0);

  const stopPolling = useCallback(() => {
    pollToken.current += 1;
  }, []);
  useEffect(() => stopPolling, [stopPolling]);

  const finish = useCallback(() => {
    setLogin({ phase: "idle" });
    setCode("");
    onChanged();
  }, [onChanged]);

  /** True when the status ends the wait. */
  const settle = useCallback(
    (snap: CliCodeResult, url: string): boolean => {
      if (snap.status === "authorized") {
        stopPolling();
        finish();
        return true;
      }
      if (["error", "expired", "invalid"].includes(snap.status)) {
        stopPolling();
        setLogin({
          phase: "error",
          message: snap.error ?? t("cli.failed"),
          url,
        });
        return true;
      }
      // The server lost the session, nothing we wait for can still arrive.
      if (snap.status === "idle") {
        stopPolling();
        setLogin({ phase: "error", message: t("cli.timed_out"), url });
        return true;
      }
      return false;
    },
    [finish, stopPolling, t],
  );

  const pollUntilResolved = useCallback(
    async (url: string) => {
      pollToken.current += 1;
      const token = pollToken.current;
      const alive = () => pollToken.current === token;
      for (let attempt = 0; attempt < POLL_TRIES; attempt += 1) {
        await sleep(POLL_MS);
        if (!alive()) return;
        const snap = await getCliLoginStatus(backend.id).catch(() => null);
        if (!alive()) return;
        if (snap && settle(snap, url)) return;
      }
      if (alive()) {
        setLogin({ phase: "error", message: t("cli.timed_out"), url });
      }
    },
    [backend.id, settle, t],
  );

  const connect = async () => {
    stopPolling();
    setLogin({ phase: "starting" });
    setCode("");
    await startCliLogin(backend.id)
      .then((start) => {
        if (start.status === "authorized") {
          finish();
          return start;
        }
        const { sessionId, verificationUrl: url } = start;
        setLogin({
          phase: start.codeEntry === false ? "polling" : "awaiting",
          sessionId,
          url,
        });
        // The CLI may finish through the browser callback in both modes.
        void pollUntilResolved(url);
        return start;
      })
      .catch((cause: unknown) => {
        setLogin({
          phase: "error",
          message: cause instanceof Error ? cause.message : String(cause),
        });
      });
  };

  /** Code accepted, CLI not flipped yet: watch detection before giving up. */
  const awaitDetection = async (sessionId: string, url: string) => {
    for (let attempt = 0; attempt < PENDING_TRIES; attempt += 1) {
      await sleep(POLL_MS);
      const snap = await getCliBackends(true).catch(() => null);
      const self = snap?.backends.find((item) => item.id === backend.id);
      if (self?.loggedIn === "yes") {
        finish();
        return;
      }
    }
    setLogin({
      phase: "error",
      message: t("cli.still_pending"),
      sessionId,
      url,
    });
  };

  const submitCode = async (sessionId: string, url: string) => {
    if (code.trim().length === 0) return;
    setLogin({ phase: "submitting", sessionId, url });
    const tokenAtSubmit = pollToken.current;
    await submitCliLoginCode(backend.id, sessionId, code.trim())
      .then(async (result) => {
        // The status poll may have resolved the row first. Its outcome wins.
        if (pollToken.current !== tokenAtSubmit) return result;
        stopPolling();
        if (result.status === "authorized") {
          finish();
        } else if ((result.status as string) === "pending") {
          await awaitDetection(sessionId, url);
        } else if (result.status === "invalid") {
          setLogin({
            phase: "error",
            message: result.error ?? t("cli.failed"),
            sessionId,
            url,
          });
          void pollUntilResolved(url);
        } else {
          setLogin({
            phase: "error",
            message: result.error ?? t("cli.failed"),
            url,
          });
        }
        return result;
      })
      .catch((cause: unknown) => {
        setLogin({
          phase: "error",
          message: cause instanceof Error ? cause.message : String(cause),
          sessionId,
          url,
        });
      });
  };

  const cancel = () => {
    stopPolling();
    void cancelCliLogin(backend.id).catch(() => undefined);
    setLogin({ phase: "idle" });
    setCode("");
  };

  const logout = async () => {
    setLoggingOut(true);
    setLogoutError(undefined);
    await cliLogout(backend.id)
      .then((result) => {
        onChanged();
        return result;
      })
      .catch((cause: unknown) => setLogoutError(cause));
    setLoggingOut(false);
  };

  const status = useCliStatus(backend);
  const canConnect =
    backend.installed &&
    backend.billing === "subscription" &&
    backend.loggedIn !== "yes";
  const session =
    login.phase === "awaiting" ||
    login.phase === "submitting" ||
    (login.phase === "error" && login.sessionId !== undefined);
  const url = "url" in login ? login.url : undefined;
  const sessionId = "sessionId" in login ? login.sessionId : undefined;

  return (
    <div className="border-b border-b-line">
      <div className="grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-14 px-16 py-14">
        <Monogram size={36}>{deriveInitials(backend.label)}</Monogram>
        <div className="flex min-w-0 flex-col gap-4">
          <span className="flex flex-wrap items-baseline gap-12">
            <span className="text-15 font-medium text-ink">
              {backend.label}
            </span>
            <Status tone={status.tone}>{status.label}</Status>
            <span className="rounded-keycap border border-line-strong px-6 py-0 text-12 leading-18 text-meta">
              {backend.billing === "subscription"
                ? t("cli.billing_subscription")
                : t("cli.billing_check")}
            </span>
          </span>
          <span className="text-13 leading-[1.45] text-meta">
            <Code color="text">{backend.bin}</Code>
            {backend.version && ` · v${backend.version}`} · {status.line}
          </span>
        </div>
        <div className="flex flex-wrap justify-end gap-6">
          {backend.loggedIn === "yes" && (
            <Button
              variant="ghost"
              size={32}
              loading={loggingOut}
              onClick={() => void logout()}
            >
              {loggingOut ? t("cli.signing_out") : t("cli.sign_out")}
            </Button>
          )}
          {canConnect && login.phase === "idle" && (
            <Button size={32} onClick={() => void connect()}>
              {t("cli.connect")}
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-12 pr-16 pl-70 empty:hidden [&:not(:empty)]:pb-14">
        {Boolean(logoutError) && <ErrorBlock error={logoutError} />}
        {!backend.installed &&
          (backend.installable ? (
            <CliInstall
              backend={backend}
              toolsDir={toolsDir}
              onChanged={onChanged}
            />
          ) : (
            <Stack gap={8}>
              <Hint>{t("install.intro")}</Hint>
              <ManualSteps backend={backend} toolsDir={toolsDir} />
            </Stack>
          ))}
        {canConnect && login.phase === "idle" && (
          <details>
            <summary className="cursor-pointer text-13 text-meta">
              {t("cli.manual_summary")}
            </summary>
            <div className="mt-8">
              <ManualSteps backend={backend} toolsDir={toolsDir} />
            </div>
          </details>
        )}
        {login.phase === "starting" && <Hint>{t("cli.starting")}</Hint>}
        {login.phase === "polling" && (
          <Stack gap={10}>
            <TextLink
              href={login.url}
              external
              icon="external"
              className="self-start"
            >
              {t("cli.open_login")}
            </TextLink>
            <Hint>{t("cli.callback_wait")}</Hint>
            <Hint>{t("cli.fallback_hint")}</Hint>
            <CodeForm
              code={code}
              onCode={setCode}
              busy={false}
              submitVariant="secondary"
              onSubmit={() => void submitCode(login.sessionId, login.url)}
            />
            <Button
              variant="ghost"
              size={32}
              className="self-start"
              onClick={cancel}
            >
              {t("cli.cancel")}
            </Button>
          </Stack>
        )}
        {session && (
          <Stack gap={10}>
            {url && (
              <TextLink
                href={url}
                external
                icon="external"
                className="self-start"
              >
                {t("cli.open_login")}
              </TextLink>
            )}
            <Hint>{t("cli.paste_hint")}</Hint>
            <CodeForm
              code={code}
              onCode={setCode}
              busy={login.phase === "submitting"}
              submitVariant="primary"
              onSubmit={() => {
                if (sessionId && url) void submitCode(sessionId, url);
              }}
            />
            <Button
              variant="ghost"
              size={32}
              className="self-start"
              onClick={cancel}
            >
              {t("cli.cancel")}
            </Button>
            {login.phase === "error" && <ErrorBlock what={login.message} />}
          </Stack>
        )}
        {login.phase === "error" && login.sessionId === undefined && (
          <ErrorBlock
            what={login.message}
            action={{ label: t("cli.retry"), onClick: () => void connect() }}
          />
        )}
        {backend.billing === "needs-verification" && (
          <Status tone="warn" className="whitespace-normal!">
            {t("cli.needs_verification")}
          </Status>
        )}
      </div>
    </div>
  );
}
