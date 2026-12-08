"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui";

/** What the wizard knows when it decides whether a step may be left. */
export type StepGate = {
  /** The server list answered; before that a second server could be made. */
  serversLoaded: boolean;
  /** A server for this entry exists (made now or earlier). */
  hasServer: boolean;
  /** The catalog vouches for the entry and its metadata checked out. */
  verified: boolean;
  /** Address entered by hand (B2); `ready` once name and address are usable. */
  manual: { ready: boolean } | null;
  authReady: boolean;
  tested: boolean;
  /** The grant is complete or can be written without an empty tool list. */
  grantable: boolean;
};

/** True when the primary button of `step` may be pressed. */
export function canContinue(step: number, gate: StepGate): boolean {
  switch (step) {
    case 0:
      if (!gate.serversLoaded) return false;
      if (gate.hasServer) return true;
      return gate.manual ? gate.manual.ready : gate.verified;
    case 1:
      return gate.authReady;
    case 2:
      return gate.tested;
    case 3:
      return gate.grantable;
    default:
      return true;
  }
}

export function WizardFooter({
  step,
  busy,
  name,
  gate,
  granted,
  existingName,
  manualFallback,
  continueHref,
  onBack,
  onConnect,
  onNext,
  onGrant,
  onFinish,
  onManual,
  onSkipReservation,
}: {
  step: number;
  busy: boolean;
  /** Display name of the service. */
  name: string;
  gate: StepGate;
  /** The plugin holds every tool it asks for. */
  granted: boolean;
  /** A server with the entered address exists and is reused. */
  existingName?: string;
  /** The catalog cannot help: offer entering the address by hand. */
  manualFallback: boolean;
  continueHref?: string;
  onBack: () => void;
  onConnect: () => void;
  onNext: () => void;
  onGrant: () => void;
  onFinish: () => void;
  onManual: () => void;
  /** Only the reservation failed: go on with the server open for agents. */
  onSkipReservation?: () => void;
}) {
  const t = useTranslations("mcp");
  const enabled = canContinue(step, gate);
  const back = step > 0 && step < 4 && (
    <Button variant="secondary" disabled={busy} onClick={onBack}>
      {t("catalog.back")}
    </Button>
  );
  const skip = step === 3 && onSkipReservation && (
    <Button variant="secondary" disabled={busy} onClick={onSkipReservation}>
      {t("catalog.continue_without_reservation")}
    </Button>
  );
  const primary = (() => {
    switch (step) {
      case 0:
        if (!gate.manual && !gate.verified && !gate.hasServer) {
          return manualFallback ? (
            <Button variant="primary" loading={busy} onClick={onManual}>
              {t("catalog.manual")}
            </Button>
          ) : null;
        }
        return (
          <Button
            variant="primary"
            loading={busy}
            disabled={!enabled}
            onClick={onConnect}
          >
            {gate.hasServer
              ? t("catalog.continue")
              : existingName
                ? t("catalog.use_existing", { name: existingName })
                : t("catalog.connect", { name })}
          </Button>
        );
      case 1:
      case 2:
        return (
          <Button variant="primary" disabled={!enabled} onClick={onNext}>
            {t("catalog.continue")}
          </Button>
        );
      case 3:
        return (
          <Button
            variant="primary"
            loading={busy}
            disabled={!enabled}
            onClick={onGrant}
          >
            {t(granted ? "catalog.continue" : "catalog.grant_and_continue")}
          </Button>
        );
      default:
        return continueHref ? (
          <Button variant="primary" icon="arrow-right" href={continueHref}>
            {t("catalog.to_workflow")}
          </Button>
        ) : (
          <Button variant="primary" onClick={onFinish}>
            {t("catalog.finish")}
          </Button>
        );
    }
  })();
  return (
    <>
      {back}
      {skip}
      {primary}
    </>
  );
}
