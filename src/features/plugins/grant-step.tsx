"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Checkbox,
  Hint,
  Row,
  Stack,
  Status,
  TextLink,
} from "@/components/ui";
import {
  getPluginGrants,
  type PluginGrantsView,
  setPluginGrants,
} from "@/lib/core/api";

import { installGrantsPayload, toggled } from "./grants-selection";
import { kernelCapabilityGrants } from "./kernel-capability-grants";
import { useKernelCapabilityText } from "./kernel-capability-text";
import {
  existingDataOf,
  type ExistingDataSummary,
  withAdoption,
} from "./plugin-data/existing-data";
import {
  ExistingDataNotice,
  GrantSaveError,
} from "./plugin-data/existing-data-notice";
import { useActivationLabel } from "./plugin-text";
import { pluginHref } from "./plugins-api";

export function hasGrantsToAsk(view: PluginGrantsView): boolean {
  return (
    view.declared.sql !== null ||
    view.declared.public_paths.length > 0 ||
    kernelCapabilityGrants(view).declared.length > 0
  );
}

/** What the plugin ended up as. Shared by the install step and the pane. */
export function GrantState({ view }: { view: PluginGrantsView }) {
  const t = useTranslations("plugins");
  const label = useActivationLabel();
  return (
    <Stack gap={4}>
      <Status tone={view.state === "active" ? "ok" : "down"}>
        {t(`grant.state_${view.state}`)}
      </Status>
      {view.state === "errored" && view.last_activation_error && (
        <Hint>{label(view.last_activation_error_code)}</Hint>
      )}
      {view.state !== "active" && view.last_activation_error && (
        <Hint>{view.last_activation_error}</Hint>
      )}
      {view.restart_pending === true && (
        <Hint>{t("grant.restart_pending")}</Hint>
      )}
    </Stack>
  );
}

export function OptionalRequires({ view }: { view: PluginGrantsView }) {
  const t = useTranslations("plugins");
  if (view.declared.optional_requires.length === 0) return null;
  return (
    <Stack gap={4}>
      <Hint>{t("grant.optional_requires")}</Hint>
      {view.declared.optional_requires.map((capability) => (
        <code
          key={capability}
          className="bg-transparent font-mono text-12 text-meta"
        >
          {capability}
        </code>
      ))}
    </Stack>
  );
}

/**
 * Last step of the install. Database and paths start on: the manifest asked.
 * Kernel capabilities start off (ADR-0407): each one is an explicit opt-in.
 */
export function GrantStep({
  grants,
  existingData = false,
  onFinish,
}: {
  grants: PluginGrantsView;
  /** The install job noted data from an earlier installation (ADR 0425). */
  existingData?: boolean;
  onFinish: () => void;
}) {
  const t = useTranslations("plugins");
  const declared = grants.declared;
  const [sql, setSql] = useState(declared.sql !== null);
  const [paths, setPaths] = useState<string[]>([...declared.public_paths]);
  const capabilities = kernelCapabilityGrants(grants).declared;
  const capabilityText = useKernelCapabilityText();
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(undefined);
  /** The kernel's summary after a 409 `runtime.sql_existing_data`. */
  const [existing, setExisting] = useState<ExistingDataSummary | null>(null);
  const [adopt, setAdopt] = useState(false);
  const [done, setDone] = useState<{
    view: PluginGrantsView;
    skipped: boolean;
  } | null>(null);

  const grant = async () => {
    setBusy(true);
    setError(undefined);
    await setPluginGrants(
      grants.id,
      withAdoption(
        installGrantsPayload(grants, { sql, paths, capabilities: chosen }),
        existing !== null && adopt,
      ),
    )
      .then((view) => {
        setDone({ view, skipped: false });
        return view;
      })
      .catch((cause: unknown) => {
        const summary = existingDataOf(cause);
        if (summary) setExisting(summary);
        else setError(cause);
      });
    setBusy(false);
  };

  const skip = async () => {
    setBusy(true);
    setError(undefined);
    await getPluginGrants(grants.id)
      .then((view) => {
        setDone({ view, skipped: true });
        return view;
      })
      .catch((cause: unknown) => setError(cause));
    setBusy(false);
  };

  if (done) {
    return (
      <Stack gap={12}>
        <GrantState view={done.view} />
        {done.skipped && <Hint>{t("grant.skipped")}</Hint>}
        <Row gap={12}>
          <Button variant="primary" size={32} onClick={onFinish}>
            {t("button.close")}
          </Button>
          <TextLink href={`${pluginHref(grants.id)}#grants`} icon="arrow-right">
            {t("grant.open_panel")}
          </TextLink>
        </Row>
      </Stack>
    );
  }

  return (
    <Stack gap={14}>
      <Stack gap={4}>
        <span className="text-14 font-medium text-ink">
          {t("grant.step_title")}
        </span>
        <Hint>{t("grant.step_intro")}</Hint>
      </Stack>
      {declared.sql && (
        <Checkbox
          checked={sql}
          disabled={busy}
          onChange={(event) => setSql(event.target.checked)}
          label={t("grant.sql_title")}
          description={`${t("grant.sql_body")} ${t("grant.sql_ledger", {
            ledger: declared.sql.ledger,
          })}`}
        />
      )}
      {declared.sql && sql && existing && (
        <ExistingDataNotice
          summary={existing}
          adopt={adopt}
          disabled={busy}
          onAdopt={setAdopt}
        />
      )}
      {declared.sql && sql && existingData && !existing && (
        <Hint>{t("grant.existing_hint")}</Hint>
      )}
      {declared.public_paths.length > 0 && (
        <Stack gap={8}>
          <Hint>{t("grant.public_paths_intro")}</Hint>
          {declared.public_paths.map((path) => (
            <Checkbox
              key={path}
              checked={paths.includes(path)}
              disabled={busy}
              onChange={(event) =>
                setPaths(toggled(paths, path, event.target.checked))
              }
              label={<span className="font-mono text-13">{path}</span>}
              description={t("grant.public_path_body")}
            />
          ))}
        </Stack>
      )}
      {capabilities.length > 0 && (
        <Stack gap={8}>
          <Hint>{t("grant.kernel_capabilities_intro")}</Hint>
          {capabilities.map((id) => {
            const detail = capabilityText(grants, id);
            return (
              <Checkbox
                key={id}
                checked={chosen.includes(id)}
                disabled={busy}
                onChange={(event) =>
                  setChosen(toggled(chosen, id, event.target.checked))
                }
                label={
                  <>
                    {detail.name}{" "}
                    <span className="font-mono text-12 text-meta">{id}</span>
                  </>
                }
                description={
                  <>
                    {detail.body}
                    {detail.tools.length > 0 && (
                      <>
                        {" "}
                        {t("grant.kernel_capability_tools")}{" "}
                        <span className="font-mono">
                          {detail.tools.join(", ")}
                        </span>
                      </>
                    )}
                  </>
                }
              />
            );
          })}
        </Stack>
      )}
      <OptionalRequires view={grants} />
      {error !== undefined && <GrantSaveError error={error} />}
      <Row gap={8}>
        <Button
          variant="primary"
          size={32}
          loading={busy}
          onClick={() => void grant()}
        >
          {t("grant.grant_and_activate")}
        </Button>
        <Button
          variant="ghost"
          size={32}
          disabled={busy}
          onClick={() => void skip()}
        >
          {t("grant.skip")}
        </Button>
      </Row>
    </Stack>
  );
}
