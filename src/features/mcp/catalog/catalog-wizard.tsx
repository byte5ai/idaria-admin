"use client";

import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";

import {
  Button,
  Hint,
  Modal,
  Stack,
  type StepItem,
  WizardSteps,
} from "@/components/ui";
import { createMcpServer, listMcpServers } from "@/lib/core/agent-builder";
import { getStorePlugin } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { McpError } from "../mcp-error";
import { AuthStep } from "./auth-step";
import {
  type CatalogEntry,
  type CatalogServer,
  connectFromCatalog,
  getPluginMcpGrants,
  isCatalogVerified,
  manualEntry,
  type ManualHint,
  manualHint,
  type PluginMcpGrants,
  requestedTools,
  verifyCatalogEntry,
} from "./catalog-api";
import { canGrant, grantComplete, grantPlugin, GrantStep } from "./grant-step";
import {
  isManualEndpoint,
  type ManualServer,
  ManualServiceStep,
} from "./manual-service-step";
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

/** Each done step says what came of it, not just a tick. */
function Steps({
  current,
  results,
}: {
  current: number;
  results: readonly (string | undefined)[];
}) {
  const t = useTranslations("mcp");
  const steps: StepItem[] = WIZARD_STEPS.map((step, index) => ({
    label: t(`catalog.step.${step}`),
    meta: index < current ? results[index] : undefined,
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
  // B2 — the catalog cannot help: the operator enters the address and the
  // wizard goes on with a stand-in entry that vouches for nothing.
  const [manual, setManual] = useState<{
    hint: ManualHint;
    server: ManualServer;
  } | null>(null);
  const known = manual
    ? undefined
    : (servers.data?.servers as CatalogServer[] | undefined)?.find(
        (server) => server.catalogId === catalogId,
      );
  const server = created ?? known ?? null;
  const [chosen, setStep] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [auth, setAuth] = useState<{ ready: boolean; summary?: string }>({
    ready: false,
  });
  const [test, setTest] = useState<{ passed: boolean; summary?: string }>({
    passed: false,
  });
  const [grants, setGrants] = useState<PluginMcpGrants | undefined>();
  // Stable reporters: the panes call them from effects.
  const reports = useMemo<Reports>(
    () => ({
      onAuthReady: (ready, summary) =>
        setAuth((prev) =>
          prev.ready === ready && prev.summary === summary
            ? prev
            : { ready, summary },
        ),
      onTested: (passed, summary) =>
        setTest((prev) =>
          prev.passed === passed && prev.summary === summary
            ? prev
            : { passed, summary },
        ),
      onGrants: setGrants,
    }),
    [],
  );
  // The incident jump lands on „Anmelden“ once the server is known.
  const initial =
    startAt !== "service" && known ? WIZARD_STEPS.indexOf(startAt) : 0;
  const step = chosen ?? initial;

  const catalogEntry = verify.data?.entry;
  const entry = manual
    ? manualEntry(catalogId, manual.hint, manual.server, catalogEntry)
    : catalogEntry;
  const startManual = async () => {
    setBusy(true);
    const hint = await manualHint(catalogId);
    setManual({
      hint,
      server: {
        name: catalogEntry?.name ?? hint.name,
        endpoint: catalogEntry?.endpoint ?? hint.endpoint,
      },
    });
    setError(undefined);
    setStep(0);
    setBusy(false);
  };
  /** A server with the same address is reused, not created twice. */
  const connectManual = async (input: ManualServer) => {
    const endpoint = input.endpoint.trim();
    const existing = ((await listMcpServers()).servers as CatalogServer[]).find(
      (item) => item.endpoint === endpoint,
    );
    const result =
      existing ??
      ((await createMcpServer({
        name: input.name.trim(),
        transport: "http",
        endpoint,
      })) as CatalogServer);
    setCreated(result);
    await servers.reload();
  };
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
      title={
        entry
          ? t("catalog.wizard_title", { name: entry.name })
          : t("catalog.wizard_title_generic")
      }
      footer={
        !entry ? (
          Boolean(verify.error) && (
            <Button
              variant="primary"
              loading={busy}
              onClick={() => void startManual()}
            >
              {t("catalog.manual")}
            </Button>
          )
        ) : (
          <WizardFooter
            step={step}
            busy={busy}
            entry={entry}
            server={server}
            verified={isCatalogVerified(entry, verify.data?.verdict)}
            authReady={auth.ready}
            tested={test.passed}
            manual={
              manual
                ? {
                    ready:
                      manual.server.name.trim() !== "" &&
                      isManualEndpoint(manual.server.endpoint),
                  }
                : null
            }
            onManual={() => void startManual()}
            grants={grants}
            continueHref={continueHref}
            onBack={() => go(Math.max(0, step - 1))}
            onConnect={() =>
              server
                ? go(1)
                : manual
                  ? void act(() => connectManual(manual.server), 1)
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
        <Steps
          current={step}
          results={[
            manual
              ? t("catalog.meta_manual")
              : verify.data &&
                  isCatalogVerified(verify.data.entry, verify.data.verdict)
                ? t("catalog.verified")
                : undefined,
            auth.summary,
            test.summary,
            grants && entry && server
              ? t(manual ? "catalog.meta_grant_manual" : "catalog.meta_grant", {
                  count: requestedTools(grants, entry.catalogId).length,
                })
              : undefined,
          ]}
        />
        {step === 0 &&
          (manual ? (
            <ManualServiceStep
              value={manual.server}
              onChange={(next) =>
                setManual((current) =>
                  current ? { ...current, server: next } : current,
                )
              }
              pluginName={manual.hint.plugin ? manual.hint.name : undefined}
            />
          ) : (
            <ServiceStep verify={verify} />
          ))}
        {step > 0 && entry && server && (
          <WizardBody
            step={step}
            entry={entry}
            server={server}
            reports={reports}
          />
        )}
        {Boolean(error) && <McpError error={error} />}
      </Stack>
    </Modal>
  );
}

type Reports = {
  onAuthReady: (ready: boolean, summary?: string) => void;
  onTested: (passed: boolean, summary?: string) => void;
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
  onTested: (passed: boolean, summary?: string) => void;
}) {
  const t = useTranslations("mcp");
  const test = useCatalogTest(server.id, entry);
  const passed = testPassed(entry, test.state);
  const listed = test.state.list.kind === "ok" ? test.state.list.count : 0;
  const summary = passed
    ? t("catalog.meta_test", {
        tools: listed ?? 0,
        calls: entry.testTools.length,
      })
    : undefined;
  useEffect(() => onTested(passed, summary), [onTested, passed, summary]);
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
      {done && (
        <Hint>
          {t(
            entry.source === "manual"
              ? "catalog.done_hint_manual"
              : "catalog.done_hint",
            { name: entry.name },
          )}
        </Hint>
      )}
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
  manual,
  grants,
  continueHref,
  onBack,
  onConnect,
  onNext,
  onFinish,
  setBusy,
  setError,
  setStep,
  onManual,
}: {
  step: number;
  busy: boolean;
  entry: CatalogEntry;
  server: CatalogServer | null;
  verified: boolean;
  authReady: boolean;
  tested: boolean;
  /** Address entered by hand (B2); `ready` once name and address are usable. */
  manual: { ready: boolean } | null;
  grants: PluginMcpGrants | undefined;
  continueHref?: string;
  onBack: () => void;
  onConnect: () => void;
  onNext: () => void;
  onFinish: () => void;
  onManual?: () => void;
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
        // A server without a catalog entry cannot fill an `mcp_server`
        // setting (the kernel refuses the catalog mismatch).
        entry.plugin && entry.source !== "manual"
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
        if (manual) {
          return (
            <Button
              variant="primary"
              loading={busy}
              disabled={!manual.ready && !server}
              onClick={onConnect}
            >
              {t(server ? "catalog.continue" : "catalog.connect", {
                name: entry.name,
              })}
            </Button>
          );
        }
        return !verified && !server ? (
          onManual && (
            <Button variant="primary" onClick={onManual}>
              {t("catalog.manual")}
            </Button>
          )
        ) : (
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
            disabled={!granted && !canGrant(entry, grants)}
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
