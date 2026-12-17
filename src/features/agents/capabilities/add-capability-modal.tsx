"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import {
  Button,
  ErrorBlock,
  Hint,
  InlineNotice,
  Modal,
  SearchInput,
  Skeleton,
  Stack,
  Status,
} from "@/components/ui";
import { uploadTypesText } from "@/features/plugins/turn-uploads";
import {
  listAgentPluginCatalog,
  type OperatorAgentDto,
  toggleAgentPlugin,
} from "@/lib/core/agents";
import { listStorePlugins } from "@/lib/core/api";
import { pickLocalized } from "@/lib/core/localized";
import { isInstalled } from "@/lib/core/plugin-counts";
import { type Plugin, storeCategoryOf } from "@/lib/core/store-types";
import { useResource } from "@/lib/use-resource";

import { ConnectSystemModal } from "../connect-system/connect-system-modal";
import { type Program, programsFor } from "../create/create-logic";
import { useBroadReachConfirm } from "../shared/broad-reach";
import { useErrorText } from "../shared/use-error-text";
import { useCapabilityText } from "./capability-name";
import { OfferRow } from "./capability-row";

/** Not installed, and something an agent can be given once it is. */
const isOffer = (plugin: Plugin) =>
  !isInstalled(plugin) &&
  plugin.install_state !== "incompatible" &&
  storeCategoryOf(plugin.kind) === "capabilities";

/**
 * The one way to give an agent a capability: what is installed first, then
 * the store. Installing grants nothing (spec 2042 §5.2), so the new entry
 * comes back to the top of this list and is given here.
 */
export function AddCapabilityModal({
  agent,
  onChanged,
  onClose,
}: {
  agent: OperatorAgentDto;
  onChanged: () => Promise<void>;
  onClose: () => void;
}) {
  const t = useTranslations("agent_capabilities");
  const tAgents = useTranslations("agents");
  const tPlugins = useTranslations("plugins");
  const locale = useLocale();
  const errorText = useErrorText();
  const textOf = useCapabilityText();
  const broadReach = useBroadReachConfirm();
  const catalog = useResource(() => listAgentPluginCatalog(), []);
  const store = useResource(() => listStorePlugins(), []);
  const [query, setQuery] = useState("");
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set());
  // What the agent had when the dialog opened: a row given here stays put.
  const [held] = useState(
    () =>
      new Set(
        agent.plugins.filter((item) => item.enabled).map((item) => item.id),
      ),
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [declined, setDeclined] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(undefined);
  const [installing, setInstalling] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);

  const storeById = useMemo(
    () => new Map((store.data?.items ?? []).map((item) => [item.id, item])),
    [store.data],
  );
  const storeText = (plugin: Plugin | undefined) =>
    plugin
      ? pickLocalized(plugin.description_localized, locale) ||
        plugin.description
      : null;

  const needle = query.trim().toLowerCase();
  const matches = (...parts: (string | null)[]) =>
    parts.some((part) => part?.toLowerCase().includes(needle));

  const open = programsFor(catalog.data?.items ?? [], null, null)
    .filter((program) => !held.has(program.id))
    .map((program) => {
      const text = textOf(program);
      return {
        program,
        name: text.name,
        description: text.description ?? storeText(storeById.get(program.id)),
      };
    })
    .sort(
      (a, b) =>
        Number(b.program.id === fresh) - Number(a.program.id === fresh) ||
        Number(a.program.further) - Number(b.program.further),
    );
  const installed = open.filter((item) =>
    matches(item.name, item.description, item.program.id),
  );
  const offers = (store.data?.items ?? [])
    .filter(isOffer)
    .filter((plugin) => matches(plugin.name, storeText(plugin), plugin.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  const freshName = open.find((item) => item.program.id === fresh)?.name;

  async function give(program: Program, name: string) {
    setBusy(program.id);
    setError(undefined);
    setDeclined(null);
    // #2054: a set that gives the agent every connected system is confirmed.
    await broadReach
      .guard(agent.name, (confirmBroadReach) =>
        toggleAgentPlugin(agent.slug, program.id, true, { confirmBroadReach }),
      )
      .then(async (saved) => {
        if (saved === undefined) {
          setDeclined(name);
          return;
        }
        setAdded((current) => new Set(current).add(program.id));
        await onChanged();
      })
      .catch((cause: unknown) => setError(cause));
    setBusy(null);
  }

  if (installing) {
    return (
      <ConnectSystemModal
        pluginId={installing}
        agents={[agent.name]}
        onChanged={() => {
          setFresh(installing);
          void store.reload();
          void catalog.reload();
        }}
        onClose={() => {
          setInstalling(null);
          setQuery("");
        }}
      />
    );
  }

  return (
    <Modal
      open
      width={640}
      onClose={busy ? undefined : onClose}
      title={t("add.title", { name: agent.name })}
      footer={
        <Button
          variant={added.size > 0 ? "primary" : "ghost"}
          disabled={busy !== null}
          onClick={onClose}
        >
          {t(added.size > 0 ? "button.done" : "button.close")}
        </Button>
      }
    >
      {broadReach.dialog}
      <Stack gap={16}>
        <SearchInput
          className="w-full"
          label={t("add.search")}
          placeholder={t("add.search")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {agent.reach?.instance_default === true && (
          <InlineNotice
            tone="warn"
            title={tAgents("plugin.instance_default_title")}
          >
            {tAgents("plugin.instance_default_hint")}
          </InlineNotice>
        )}
        {fresh && freshName && !added.has(fresh) && (
          <InlineNotice
            tone="info"
            title={t("add.ready", { capability: freshName, name: agent.name })}
          />
        )}
        {error !== undefined && (
          <ErrorBlock error={error} what={errorText(error)} />
        )}
        {declined && <Hint>{t("add.declined", { capability: declined })}</Hint>}

        {catalog.error !== undefined && !catalog.data ? (
          <ErrorBlock
            error={catalog.error}
            what={errorText(catalog.error)}
            onRetry={() => void catalog.reload()}
          />
        ) : !catalog.data ? (
          <Skeleton height={200} />
        ) : (
          <Stack gap={8}>
            <span className="text-13 font-medium text-ink">
              {t("add.installed")}
            </span>
            {installed.length === 0 ? (
              <Hint>
                {needle
                  ? t("add.no_match")
                  : t("add.installed_empty", { name: agent.name })}
              </Hint>
            ) : (
              <ul className="m-0 flex list-none flex-col rounded-panel border border-line p-0">
                {installed.map(({ program, name, description }) => {
                  const uploads = storeById.get(program.id)?.permissions_summary
                    .turn_uploads;
                  return (
                    <OfferRow
                      key={program.id}
                      name={name}
                      description={
                        uploads ? (
                          // ADR-0415: giving it is the consent, so it is said here.
                          <>
                            {description}{" "}
                            {tPlugins("grant_agents.reads_uploads")} (
                            {uploadTypesText(uploads.media_types)}).
                          </>
                        ) : (
                          description
                        )
                      }
                    >
                      {added.has(program.id) ? (
                        <Status tone="ok">{t("add.added")}</Status>
                      ) : (
                        <Button
                          size={32}
                          aria-label={t("add.give_aria", { capability: name })}
                          loading={busy === program.id}
                          disabled={busy !== null}
                          onClick={() => void give(program, name)}
                        >
                          {t("button.give")}
                        </Button>
                      )}
                    </OfferRow>
                  );
                })}
              </ul>
            )}
          </Stack>
        )}

        {store.error !== undefined && !store.data && (
          <InlineNotice tone="warn" title={t("add.store_failed")} />
        )}
        {offers.length > 0 && (
          <Stack gap={8}>
            <span className="text-13 font-medium text-ink">
              {t("add.store")}
            </span>
            <Hint>{t("add.store_hint", { name: agent.name })}</Hint>
            <ul className="m-0 flex list-none flex-col rounded-panel border border-line p-0">
              {offers.map((plugin) => (
                <OfferRow
                  key={plugin.id}
                  name={plugin.name}
                  description={storeText(plugin)}
                >
                  <Button
                    size={32}
                    variant="ghost"
                    aria-label={t("add.install_aria", {
                      capability: plugin.name,
                    })}
                    disabled={busy !== null}
                    onClick={() => setInstalling(plugin.id)}
                  >
                    {t("button.install")}
                  </Button>
                </OfferRow>
              ))}
            </ul>
          </Stack>
        )}
      </Stack>
    </Modal>
  );
}
