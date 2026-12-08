"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import {
  Button,
  Hint,
  Modal,
  Skeleton,
  Stack,
  type StepItem,
  WizardSteps,
} from "@/components/ui";
import { getMcpAuthStatus, listMcpServers } from "@/lib/core/agent-builder";
import { getStorePlugin } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { McpError } from "../mcp-error";
import { ServerAuth, ServerDelegation } from "../server-auth";
import {
  type CatalogEntry,
  type CatalogServer,
  connectFromCatalog,
  getPluginMcpGrants,
  isCatalogVerified,
  type PluginMcpGrants,
  verifyCatalogEntry,
} from "./catalog-api";
import { grantComplete, grantPlugin, GrantStep } from "./grant-step";
import { fillPluginServerSetting } from "./plugin-setting";
import { ServiceStep } from "./service-step";
import { testPassed, TestStep, useCatalogTest } from "./test-step";

export const WIZARD_STEPS = [
  "service",
  "auth",
  "test",
  "grant",
  "next",
] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];

type Props = {
  catalogId: string;
  /** `auth` opens at „Anmelden“ when the server exists (incident jump). */
  startAt?: WizardStep;
  /** Where „Weiter zum Workflow“ leads; without it the button just closes. */
  continueHref?: string;
  onDone?: (server: CatalogServer) => void;
  onClose: () => void;
};

function AuthStep({
  server,
  entry,
  onReady,
}: {
  server: CatalogServer;
  entry: CatalogEntry;
  onReady: (ready: boolean) => void;
}) {
  const t = useTranslations("mcp");
  const auth = useResource(() => getMcpAuthStatus(server.id), [server.id]);
  const status = auth.data;
  const delegation = status?.delegation ?? server.delegation;
  const ready = Boolean(status && (!status.protected || status.connected));
  useEffect(() => onReady(ready), [onReady, ready]);
  if (auth.loading && !status) return <Skeleton height={120} />;
  return (
    <Stack gap={16}>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-28 max-md:grid-cols-1">
        <ServerAuth
          server={server}
          auth={auth}
          onConnected={() => void auth.reload()}
        />
        {delegation && (
          <ServerDelegation
            server={server}
            delegation={delegation}
            identityResolved={status?.identityResolved}
            onChanged={async () => {
              await auth.reload();
            }}
          />
        )}
      </div>
      {entry.recommendedDelegation === "service" &&
        delegation !== "service" && (
          <Hint>{t("catalog.recommend_service")}</Hint>
        )}
    </Stack>
  );
}

function Steps({ current }: { current: number }) {
  const t = useTranslations("mcp");
  const steps: StepItem[] = WIZARD_STEPS.map((step, index) => ({
    label: t(`catalog.step.${step}`),
    state: index < current ? "done" : index === current ? "current" : "pending",
  }));
  return <WizardSteps steps={steps} />;
}

/**
 * ADR 0418 — connect a service from the curated catalog in five steps:
 * Dienst → Anmelden → Testen → Freigeben → Weiter zum Workflow.
 */
export function CatalogWizard({
  catalogId,
  startAt = "service",
  continueHref,
  onDone,
  onClose,
}: Props) {
  const t = useTranslations("mcp");
  const verify = useResource(() => verifyCatalogEntry(catalogId), [catalogId]);
  const servers = useResource(() => listMcpServers(), []);
  const [created, setCreated] = useState<CatalogServer | null>(null);
  const known = (servers.data?.servers as CatalogServer[] | undefined)?.find(
    (server) => server.catalogId === catalogId,
  );
  const server = created ?? known ?? null;
  const [chosen, setStep] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [authReady, setAuthReady] = useState(false);
  const [tested, setTested] = useState(false);
  const [grants, setGrants] = useState<PluginMcpGrants | undefined>();
  // The incident jump lands on „Anmelden“ once the server is known.
  const initial =
    startAt !== "service" && known ? WIZARD_STEPS.indexOf(startAt) : 0;
  const step = chosen ?? initial;

  const entry = verify.data?.entry;
  const go = (next: number) => {
    setError(undefined);
    setStep(next);
  };
  const act = async (job: () => Promise<unknown>, next: number) => {
    setBusy(true);
    setError(undefined);
    await job()
      .then(() => setStep(next))
      .catch((cause: unknown) => setError(cause));
    setBusy(false);
  };

  return (
    <Modal
      open
      onClose={busy ? undefined : onClose}
      width={1120}
      title={t("catalog.wizard_title", { name: entry?.name ?? catalogId })}
      footer={
        entry && (
          <WizardFooter
            step={step}
            busy={busy}
            entry={entry}
            server={server}
            verified={isCatalogVerified(entry, verify.data?.verdict)}
            authReady={authReady}
            tested={tested}
            grants={grants}
            continueHref={continueHref}
            onBack={() => go(Math.max(0, step - 1))}
            onConnect={() =>
              server
                ? go(1)
                : void act(async () => {
                    const result = await connectFromCatalog(catalogId);
                    setCreated(result.server);
                    await servers.reload();
                  }, 1)
            }
            onNext={() => go(step + 1)}
            onFinish={() => {
              if (server) onDone?.(server);
              onClose();
            }}
            setBusy={setBusy}
            setError={setError}
            setStep={setStep}
          />
        )
      }
    >
      <Stack gap={20}>
        <Steps current={step} />
        {step === 0 && <ServiceStep verify={verify} />}
        {step > 0 && entry && server && (
          <WizardBody
            step={step}
            entry={entry}
            server={server}
            reports={{
              onAuthReady: setAuthReady,
              onTested: setTested,
              onGrants: setGrants,
            }}
          />
        )}
        {Boolean(error) && <McpError error={error} />}
      </Stack>
    </Modal>
  );
}

type Reports = {
  onAuthReady: (ready: boolean) => void;
  onTested: (passed: boolean) => void;
  onGrants: (grants: PluginMcpGrants | undefined) => void;
};

function WizardBody({
  step,
  entry,
  server,
  reports,
}: {
  step: number;
  entry: CatalogEntry;
  server: CatalogServer;
  reports: Reports;
}) {
  if (step === 1) {
    return (
      <AuthStep server={server} entry={entry} onReady={reports.onAuthReady} />
    );
  }
  if (step === 2) {
    return (
      <TestPane entry={entry} server={server} onTested={reports.onTested} />
    );
  }
  return (
    <GrantPane
      entry={entry}
      server={server}
      done={step === 4}
      onGrants={reports.onGrants}
    />
  );
}

function TestPane({
  entry,
  server,
  onTested,
}: {
  entry: CatalogEntry;
  server: CatalogServer;
  onTested: (passed: boolean) => void;
}) {
  const test = useCatalogTest(server.id, entry);
  const passed = testPassed(entry, test.state);
  useEffect(() => onTested(passed), [onTested, passed]);
  return <TestStep entry={entry} test={test} />;
}

function GrantPane({
  entry,
  server,
  done,
  onGrants,
}: {
  entry: CatalogEntry;
  server: CatalogServer;
  done: boolean;
  onGrants: (grants: PluginMcpGrants | undefined) => void;
}) {
  const t = useTranslations("mcp");
  const grants = useResource(
    () =>
      entry.plugin
        ? getPluginMcpGrants(entry.plugin)
        : Promise.resolve(undefined),
    [entry.plugin, done],
  );
  const plugin = useResource(
    () =>
      entry.plugin
        ? getStorePlugin(entry.plugin).then((detail) => detail.plugin.name)
        : Promise.resolve(undefined),
    [entry.plugin],
  );
  const data = grants.data ?? undefined;
  useEffect(() => onGrants(data), [onGrants, data]);
  return (
    <Stack gap={12}>
      <GrantStep
        entry={entry}
        server={server}
        grants={entry.plugin ? grants : null}
        pluginName={plugin.data ?? undefined}
      />
      {done && <Hint>{t("catalog.done_hint", { name: entry.name })}</Hint>}
    </Stack>
  );
}

function WizardFooter({
  step,
  busy,
  entry,
  server,
  verified,
  authReady,
  tested,
  grants,
  continueHref,
  onBack,
  onConnect,
  onNext,
  onFinish,
  setBusy,
  setError,
  setStep,
}: {
  step: number;
  busy: boolean;
  entry: CatalogEntry;
  server: CatalogServer | null;
  verified: boolean;
  authReady: boolean;
  tested: boolean;
  grants: PluginMcpGrants | undefined;
  continueHref?: string;
  onBack: () => void;
  onConnect: () => void;
  onNext: () => void;
  onFinish: () => void;
  setBusy: (busy: boolean) => void;
  setError: (error: unknown) => void;
  setStep: (step: number) => void;
}) {
  const t = useTranslations("mcp");
  const granted = server ? grantComplete(entry, server, grants) : false;
  const back = step > 0 && step < 4 && (
    <Button variant="secondary" disabled={busy} onClick={onBack}>
      {t("catalog.back")}
    </Button>
  );
  const grant = async () => {
    if (!server) return;
    setBusy(true);
    setError(undefined);
    await grantPlugin(entry, server, grants)
      .then(() =>
        entry.plugin
          ? fillPluginServerSetting(entry.plugin, entry.catalogId, server.id)
          : [],
      )
      .then(() => setStep(4))
      .catch((cause: unknown) => setError(cause));
    setBusy(false);
  };
  const primary = (() => {
    switch (step) {
      case 0:
        return (
          <Button
            variant="primary"
            loading={busy}
            disabled={!verified && !server}
            onClick={onConnect}
          >
            {t(server ? "catalog.continue" : "catalog.connect", {
              name: entry.name,
            })}
          </Button>
        );
      case 1:
        return (
          <Button variant="primary" disabled={!authReady} onClick={onNext}>
            {t("catalog.continue")}
          </Button>
        );
      case 2:
        return (
          <Button variant="primary" disabled={!tested} onClick={onNext}>
            {t("catalog.continue")}
          </Button>
        );
      case 3:
        return (
          <Button
            variant="primary"
            loading={busy}
            onClick={() => void (granted ? setStep(4) : grant())}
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
      {primary}
    </>
  );
}
