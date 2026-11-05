"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  formatClock,
  Modal,
  Prose,
  Status,
  useNow,
} from "@/components/ui";

import { relogin, useSession } from "./session-provider";

const CARD =
  "fixed right-20 bottom-20 z-50 box-content w-[min(400px,calc(100vw-78px))] rounded-panel border border-line-strong bg-lit px-18 py-16 shadow-lit";

function WarningCard({ onDismiss }: { onDismiss: () => void }) {
  const t = useTranslations("session");
  const { clock, renewState, renew } = useSession();
  const now = useNow();
  const remaining =
    clock !== null && now !== null
      ? Math.ceil((clock.expiresAtLocal - now) / 1000)
      : null;

  const relogLabel = t("button.relogin");
  const later = (
    <Button variant="ghost" size={32} onClick={onDismiss}>
      {t("button.later")}
    </Button>
  );

  let body = t("warning.body");
  let actions = (
    <>
      <Button
        variant="primary"
        size={32}
        loading={renewState === "pending"}
        onClick={renew}
      >
        {renewState === "pending"
          ? t("button.renewing")
          : t("button.still_here")}
      </Button>
      {later}
    </>
  );

  if (clock !== null && !clock.canRenew) {
    body = t("warning.cap");
    actions = (
      <>
        <Button variant="primary" size={32} onClick={relogin}>
          {t("button.relogin_now")}
        </Button>
        {later}
      </>
    );
  } else if (renewState === "refused") {
    body = t("warning.refused");
    actions = (
      <>
        <Button variant="primary" size={32} onClick={relogin}>
          {relogLabel}
        </Button>
        {later}
      </>
    );
  } else if (renewState === "error") {
    body = t("warning.failed");
    actions = (
      <>
        <Button variant="primary" size={32} onClick={renew}>
          {t("button.retry")}
        </Button>
        <Button size={32} onClick={relogin}>
          {relogLabel}
        </Button>
        {later}
      </>
    );
  }

  return (
    <div role="alert" className={`${CARD} flex flex-col gap-10`}>
      <div className="flex items-baseline justify-between">
        <span className="text-15 font-medium text-ink">
          {t("warning.title")}
        </span>
        <span role="timer" className="text-22 font-light text-ink tabular-nums">
          {remaining === null ? null : formatClock(remaining)}
        </span>
      </div>
      <span className="text-14 leading-[1.5] text-text">{body}</span>
      <div className="flex flex-wrap gap-8">{actions}</div>
    </div>
  );
}

/** Warning, renewal receipt and the blocking end of a session. */
export function SessionWatch() {
  const t = useTranslations("session");
  const format = useFormatter();
  const { phase, endReason, renewedUntil, clock } = useSession();
  // Dismissed for this end of the session; a new one warns again.
  const [dismissedFor, setDismissedFor] = useState<number | null>(null);

  if (phase === "expired") {
    const revoked = endReason === "revoked";
    return (
      <Modal
        open
        width={420}
        title={revoked ? t("ended.title") : t("expired.title")}
        footer={
          <Button variant="primary" onClick={relogin}>
            {t("button.relogin")}
          </Button>
        }
      >
        <Prose>{revoked ? t("ended.body") : t("expired.body")}</Prose>
      </Modal>
    );
  }

  if (phase === "warning" && clock !== null) {
    if (dismissedFor === clock.expiresAtLocal) return null;
    return (
      <WarningCard onDismiss={() => setDismissedFor(clock.expiresAtLocal)} />
    );
  }

  if (renewedUntil !== null) {
    return (
      <div role="status" className={CARD}>
        <Status tone="ok">
          {t("renewed", {
            time: format.dateTime(new Date(renewedUntil), {
              hour: "2-digit",
              minute: "2-digit",
            }),
          })}
        </Status>
      </div>
    );
  }

  return null;
}
