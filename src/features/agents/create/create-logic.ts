import type { AgentAvailability } from "@/lib/core/agent-availability";
import { slugFromName } from "@/lib/core/agent-create-flow";
import type { AgentTemplatePrefillDto } from "@/lib/core/agent-templates";
import type { PluginCatalogEntryDto } from "@/lib/core/agents";
import { BUSINESS_CASES, normalizePluginId } from "@/lib/core/business-cases";
import type { PersonalityConfig } from "@/lib/core/personality-types";

export const OTHER_AREA = "other";
export const AREAS: readonly string[] = [
  ...BUSINESS_CASES.map((item) => item.id),
  OTHER_AREA,
];

/** `template` keeps the character the template brings. */
export const TONES = ["casual", "friendly", "formal"] as const;
export type Tone = (typeof TONES)[number] | "template";

const TONE_AXES: Record<(typeof TONES)[number], PersonalityConfig["axes"]> = {
  casual: { formality: 20, warmth: 75, humor: 60 },
  friendly: { formality: 50, warmth: 70 },
  formal: { formality: 85, humor: 10 },
};

export function personalityFor(
  tone: Tone,
  template: PersonalityConfig | null,
): PersonalityConfig | null {
  if (tone === "template") return template;
  return {
    ...template,
    axes: { ...template?.axes, ...TONE_AXES[tone] },
  };
}

const SLUG_MAX = 64;
/** Path segments the kernel and this app use themselves. */
const RESERVED = ["deleted", "onboarding", "moderation-engine"];

/** A free slug for a name: nobody has to know that slugs exist. */
export function freeSlug(name: string, taken: readonly string[]): string {
  const base = slugFromName(name) || "agent";
  const used = new Set([...taken, ...RESERVED]);
  if (!used.has(base)) return base;
  for (let count = 2; ; count += 1) {
    const suffix = `-${String(count)}`;
    const next = `${base.slice(0, SLUG_MAX - suffix.length).replace(/-+$/, "")}${suffix}`;
    if (!used.has(next)) return next;
  }
}

/** The web chat knows a person by e-mail, so this reaches exactly them. */
export function onlyFor(email: string): AgentAvailability {
  return {
    everyone: false,
    channels: null,
    principals: [`user:${email.trim().toLowerCase()}`],
  };
}

export const FOR_EVERYONE: AgentAvailability = {
  everyone: true,
  channels: null,
  principals: [],
};

/** Built-in capabilities with a name and a sentence in plain words. */
const PLAIN_TEXT: Readonly<Record<string, string>> = {
  "kernel:calendar": "calendar",
  "kernel:routines": "routines",
  "kernel:transcription": "transcription",
  "kernel:triggers": "triggers",
  "kernel:sandbox": "sandbox",
  "kernel:publish": "publish",
  "kernel:processMemory": "process_memory",
  "kernel:selfExtension": "self_extension",
  "@idaria/plugin-discussion": "discussion",
  "@idaria/plugin-privacy-guard": "privacy_shield",
  "@idaria/plugin-quality-guard": "quality_guard",
  "@idaria/agent-seo-analyst": "seo",
};

/** Built in, but nothing a first agent needs: shown on demand. */
const FURTHER = new Set([
  "triggers",
  "sandbox",
  "publish",
  "process_memory",
  "self_extension",
  "discussion",
  "privacy_shield",
  "quality_guard",
  "seo",
]);

export type Program = {
  id: string;
  /** Key in `agent_create.program`, where the catalogue explains it. */
  textKey?: string;
  /** Shown only on demand. */
  further: boolean;
  name: string;
  recommended: boolean;
};

/**
 * What the agent may be given: the installed capabilities, those the area or
 * the template suggests first. What is not installed is not mentioned.
 */
export function programsFor(
  catalog: readonly Pick<PluginCatalogEntryDto, "id" | "name" | "capability">[],
  areaId: string | null,
  template: AgentTemplatePrefillDto | null,
): Program[] {
  const area = BUSINESS_CASES.find((item) => item.id === areaId);
  const suggested = [
    // Where the agent is reached is not a program it looks things up in.
    ...(area?.plugins.filter((item) => item.category !== "channels") ?? []).map(
      (item) => item.id,
    ),
    ...(template?.template.suggested_capabilities ?? []).map(
      (item) => item.plugin_id,
    ),
  ];
  const wanted = new Set(suggested.map(normalizePluginId));
  const installed = catalog
    .filter((item) => item.capability === true)
    .map((item) => {
      const textKey = PLAIN_TEXT[item.id];
      const recommended = wanted.has(normalizePluginId(item.id));
      return {
        id: item.id,
        name: item.name,
        textKey,
        recommended,
        further: !recommended && textKey !== undefined && FURTHER.has(textKey),
      };
    });
  return [
    ...installed.filter((item) => item.recommended),
    ...installed.filter((item) => !item.recommended),
  ];
}
