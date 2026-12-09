"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";

import { Code, Hint, Prose, Row, Stack } from "@/components/ui";
import {
  archetypeText,
  isKnownCode,
  KNOWN_ARCHETYPE_ADDITIONS,
  KNOWN_ARCHETYPE_OMISSIONS,
  KNOWN_ARCHETYPE_REQUIREMENTS,
  type PluginArchetype,
} from "@/lib/core/archetypes";

import { channelName } from "./channel-names";
import {
  type InstallRefusal,
  NO_UPDATE_EXTRAS,
  type TurnUploadsDeclaration,
  type UpdateReason,
  type UpdateRefusalExtras,
} from "./install-confirm";
import { KeptDataConfirmBody } from "./kept-data-confirm-body";
import { uploadTypesText } from "./turn-uploads";

function DescriptorList({
  heading,
  empty,
  items,
}: {
  heading: string;
  empty: string;
  items: readonly string[];
}) {
  return (
    <section className="flex flex-col gap-4">
      <h3 className="m-0 text-13 font-medium text-ink">{heading}</h3>
      {items.length === 0 ? (
        <Hint>{empty}</Hint>
      ) : (
        <ul className="m-0 flex list-disc flex-col gap-4 pl-20 text-14 leading-[1.5] text-text">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** What an archetype plugin adds and what its agents never get (#2088). */
export function ArchetypeConfirmBody({
  pluginName,
  archetype,
}: {
  pluginName: string;
  archetype: PluginArchetype;
}) {
  const t = useTranslations("plugins");
  const locale = useLocale();
  const name = archetypeText(archetype.label, locale) ?? archetype.id;
  const description = archetypeText(archetype.description, locale);
  const line = (
    group: "omission" | "addition" | "requirement",
    known: readonly string[],
    code: string,
  ) =>
    isKnownCode(known, code)
      ? t(`archetype_confirm.${group}.${code}`)
      : t("archetype_confirm.unknown_entry", { code });

  return (
    <Stack gap={16}>
      <Prose>{t("archetype_confirm.lead", { plugin: pluginName, name })}</Prose>
      {description && <Prose>{description}</Prose>}
      <DescriptorList
        heading={t("archetype_confirm.adds_heading")}
        empty={t("archetype_confirm.adds_empty")}
        items={archetype.adds.map((code) =>
          line("addition", KNOWN_ARCHETYPE_ADDITIONS, code),
        )}
      />
      <DescriptorList
        heading={t("archetype_confirm.omits_heading")}
        empty={t("archetype_confirm.omits_empty")}
        items={archetype.omits.map((code) =>
          line("omission", KNOWN_ARCHETYPE_OMISSIONS, code),
        )}
      />
      {archetype.requires.length > 0 && (
        <DescriptorList
          heading={t("archetype_confirm.requires_heading")}
          empty=""
          items={archetype.requires.map((code) =>
            line("requirement", KNOWN_ARCHETYPE_REQUIREMENTS, code),
          )}
        />
      )}
      <Hint>{t("archetype_confirm.note")}</Hint>
    </Stack>
  );
}

/** Spec 2042 §5.10: infrastructure of idaria itself, installed on request. */
export function SystemModuleConfirmBody({
  pluginName,
}: {
  pluginName: string;
}) {
  const t = useTranslations("plugins");
  return (
    <Prose>{t("system_module_confirm.lead", { plugin: pluginName })}</Prose>
  );
}

/** The body of an install refusal, whichever kind it is. */
export function InstallRefusalBody({
  refusal,
  pluginName,
}: {
  refusal: InstallRefusal;
  pluginName: string;
}) {
  return refusal.kind === "archetype" ? (
    <ArchetypeConfirmBody
      pluginName={pluginName}
      archetype={refusal.archetype}
    />
  ) : refusal.kind === "kept_data" ? (
    <KeptDataConfirmBody pluginName={pluginName} summary={refusal.summary} />
  ) : (
    <SystemModuleConfirmBody pluginName={pluginName} />
  );
}

export function useRefusalTitle(): (
  refusal: InstallRefusal,
  pluginName: string,
) => string {
  const t = useTranslations("plugins");
  const locale = useLocale();
  return (refusal, pluginName) =>
    refusal.kind === "archetype"
      ? t("archetype_confirm.title", {
          name:
            archetypeText(refusal.archetype.label, locale) ??
            refusal.archetype.id,
        })
      : refusal.kind === "kept_data"
        ? t("kept_data_confirm.title", { plugin: pluginName })
        : t("system_module_confirm.title", { plugin: pluginName });
}

export function useRefusalConfirmLabel(): (refusal: InstallRefusal) => string {
  const t = useTranslations("plugins");
  const locale = useLocale();
  return (refusal) =>
    refusal.kind === "archetype"
      ? t("archetype_confirm.confirm", {
          name:
            archetypeText(refusal.archetype.label, locale) ??
            refusal.archetype.id,
        })
      : refusal.kind === "kept_data"
        ? t("kept_data_confirm.confirm")
        : t("system_module_confirm.confirm");
}

/** ADR-0407: the capabilities an update newly requests, granted later. */
function KernelCapabilitiesReason({
  capabilities,
}: {
  capabilities: readonly string[];
}) {
  const t = useTranslations("plugins");
  return (
    <Stack gap={4}>
      <span>{t("update_confirm.reason_adds_kernel_capabilities")}</span>
      {capabilities.length > 0 && (
        <Row gap={6}>
          {capabilities.map((id) => (
            <Code key={id}>{id}</Code>
          ))}
        </Row>
      )}
      <Hint>{t("update_confirm.kernel_capabilities_not_granted")}</Hint>
    </Stack>
  );
}

/** ADR-0420: the update newly asks to write to people directly. */
function DirectMessagesReason({ channels }: { channels: readonly string[] }) {
  const t = useTranslations("plugins");
  return (
    <Stack gap={4}>
      <span>
        {channels.length > 0
          ? t("update_confirm.reason_adds_direct_messages_on", {
              channels: channels.map(channelName).join(", "),
            })
          : t("update_confirm.reason_adds_direct_messages")}
      </span>
      <Hint>{t("update_confirm.direct_messages_not_granted")}</Hint>
    </Stack>
  );
}

/**
 * ADR-0415/0433: the update reads uploads newly or more widely, or no longer
 * requires the agent's model to keep away from them.
 */
function TurnUploadsReason({
  declaration,
  installedRequiresIngestOff,
}: {
  declaration: TurnUploadsDeclaration | null;
  installedRequiresIngestOff?: boolean;
}) {
  const t = useTranslations("plugins");
  const format = useFormatter();
  const dropsIngestOff =
    installedRequiresIngestOff === true &&
    declaration !== null &&
    !declaration.requiresIngestOff;
  return (
    <Stack gap={4}>
      <span>{t("update_confirm.reason_adds_turn_uploads")}</span>
      {declaration && (
        <Hint>
          {t("update_confirm.turn_uploads_declared", {
            types: uploadTypesText(declaration.mediaTypes),
            size: format.number(declaration.maxBytes / 1_048_576, {
              maximumFractionDigits: 1,
            }),
          })}
        </Hint>
      )}
      {dropsIngestOff ? (
        <span>{t("update_confirm.turn_uploads_drops_ingest_off")}</span>
      ) : (
        declaration?.requiresIngestOff && (
          <Hint>
            {t(
              installedRequiresIngestOff === true
                ? "update_confirm.turn_uploads_keeps_ingest_off"
                : "update_confirm.turn_uploads_requires_ingest_off",
            )}
          </Hint>
        )
      )}
    </Stack>
  );
}

/** ADR-0423: capabilities stop being workflow-only and reach agents. */
function ConductorOnlyRemovedReason({
  tools,
  agents,
}: {
  tools: readonly string[];
  agents: readonly string[] | null;
}) {
  const t = useTranslations("plugins");
  return (
    <Stack gap={4}>
      <span>{t("update_confirm.reason_removes_conductor_only")}</span>
      {tools.length > 0 && (
        <Row gap={6}>
          {tools.map((id) => (
            <Code key={id}>{id}</Code>
          ))}
        </Row>
      )}
      {agents !== null &&
        (agents.length === 0 ? (
          <Hint>{t("update_confirm.conductor_only_no_agents")}</Hint>
        ) : (
          <Stack gap={4}>
            <span>
              {t("update_confirm.conductor_only_agents", {
                count: agents.length,
              })}
            </span>
            <Row gap={6}>
              {agents.map((slug) => (
                <Code key={slug}>{slug}</Code>
              ))}
            </Row>
          </Stack>
        ))}
    </Stack>
  );
}

/** The reasons an update needs a confirmation. */
export function UpdateReasonList({
  reasons,
  extras = NO_UPDATE_EXTRAS,
  installedRequiresIngestOff,
}: {
  reasons: readonly UpdateReason[];
  extras?: UpdateRefusalExtras;
  /** ADR-0433: the installed version requires upload ingest off; unknown
   *  when absent (an upload of a package names no installed version). */
  installedRequiresIngestOff?: boolean;
}) {
  const t = useTranslations("plugins");
  return (
    <Stack gap={8}>
      <Prose>{t("update_confirm.intro")}</Prose>
      {reasons.length > 0 && (
        <ul className="m-0 flex list-disc flex-col gap-4 pl-20 text-14 leading-[1.5] text-text">
          {reasons.map((reason) => (
            <li key={reason}>
              {reason === "adds_kernel_capabilities" ? (
                <KernelCapabilitiesReason
                  capabilities={extras.kernelCapabilities}
                />
              ) : reason === "adds_direct_messages" ? (
                <DirectMessagesReason channels={extras.directMessageChannels} />
              ) : reason === "adds_turn_uploads" ? (
                <TurnUploadsReason
                  declaration={extras.turnUploads}
                  installedRequiresIngestOff={installedRequiresIngestOff}
                />
              ) : reason === "removes_conductor_only" ? (
                <ConductorOnlyRemovedReason
                  tools={extras.conductorOnlyRemoved}
                  agents={extras.agentsGainingTools}
                />
              ) : (
                t(`update_confirm.reason_${reason}`)
              )}
            </li>
          ))}
        </ul>
      )}
    </Stack>
  );
}
