"use client";

import { useTranslations } from "next-intl";
import { useCallback, useMemo, useState } from "react";

import {
  Button,
  ErrorBlock,
  Hint,
  InlineNotice,
  Pane,
  Segmented,
  Skeleton,
  Spacer,
  Stack,
  Status,
} from "@/components/ui";
import {
  type AgentIdentityDto,
  type AgentIdentityInput,
  type AgentIdentityWriteDto,
  type AnswerVerbosity,
  deleteAgentAvatar,
  getAgentIdentity,
  isAnswerVerbosity,
  saveAgentIdentity,
  uploadAgentAvatar,
} from "@/lib/core/agent-identity";
import type { QualityConfig } from "@/lib/core/builder-types";
import type { PersonaConfig } from "@/lib/core/persona-types";
import { useResource } from "@/lib/use-resource";

import { snakeKey, useErrorText } from "../shared/use-error-text";
import {
  CharacterEditor,
  PersonaOverview,
  usePersonaConflicts,
} from "./identity-character";
import {
  BoundariesEditor,
  COLOR,
  ProfileEditor,
  type ProfileForm,
  PromptPreview,
} from "./identity-sections";

const SECTIONS = ["profile", "character", "boundaries", "prompt"] as const;
type Section = (typeof SECTIONS)[number];

type Draft = {
  form: ProfileForm;
  instructions: string;
  persona: PersonaConfig;
  quality: QualityConfig;
  customText: string;
};

function toDraft(dto: AgentIdentityDto): Draft {
  const identity = dto.identity;
  return {
    form: {
      display_name: identity.display_name ?? "",
      short_description: identity.short_description ?? "",
      long_description: identity.long_description ?? "",
      accent_color: identity.accent_color ?? "",
      verbosity: identity.verbosity ?? "",
    },
    instructions: identity.instructions ?? "",
    persona: identity.persona ?? {},
    quality: identity.quality ?? {},
    customText: (identity.quality?.boundaries?.custom ?? []).join("\n"),
  };
}

function orNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function compact<T extends object>(value: T): T | null {
  return Object.keys(value).length > 0 ? value : null;
}

function normalizeQuality(draft: Draft): QualityConfig {
  const presets = draft.quality.boundaries?.presets ?? [];
  const custom = draft.customText
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const boundaries = {
    ...(presets.length > 0 ? { presets } : {}),
    ...(custom.length > 0 ? { custom } : {}),
  };
  return {
    ...(draft.quality.sycophancy
      ? { sycophancy: draft.quality.sycophancy }
      : {}),
    ...(Object.keys(boundaries).length > 0 ? { boundaries } : {}),
  };
}

function toInput(draft: Draft): AgentIdentityInput {
  const verbosity = draft.form.verbosity;
  return {
    display_name: orNull(draft.form.display_name),
    short_description: orNull(draft.form.short_description),
    long_description: orNull(draft.form.long_description),
    instructions: orNull(draft.instructions),
    accent_color: orNull(draft.form.accent_color),
    verbosity: isAnswerVerbosity(verbosity)
      ? (verbosity as AnswerVerbosity)
      : null,
    persona: compact(draft.persona),
    quality: compact(normalizeQuality(draft)),
  };
}

/** Number of top-level fields that differ, for the unsaved count. */
function countChanges(a: AgentIdentityInput, b: AgentIdentityInput): number {
  const keys = Object.keys(a) as (keyof AgentIdentityInput)[];
  return keys.filter((key) => JSON.stringify(a[key]) !== JSON.stringify(b[key]))
    .length;
}

function Editor({
  slug,
  dto: loaded,
}: {
  slug: string;
  dto: AgentIdentityDto;
}) {
  const t = useTranslations("orchestrators");
  const errorText = useErrorText();
  const [dto, setDto] = useState(loaded);
  const [saved, setSaved] = useState(() => toDraft(loaded));
  const [draft, setDraft] = useState(saved);
  const [section, setSection] = useState<Section>("profile");
  const [busy, setBusy] = useState<"save" | "avatar" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<AgentIdentityWriteDto | null>(null);
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());

  const quality = useMemo(() => normalizeQuality(draft), [draft]);
  const { warnings, byAxis } = usePersonaConflicts(quality, draft.persona);
  const changes = useMemo(
    () => countChanges(toInput(saved), toInput(draft)),
    [saved, draft],
  );
  const colorInvalid =
    draft.form.accent_color.trim() !== "" &&
    !COLOR.test(draft.form.accent_color.trim());
  const dirty = changes > 0;

  const apply = useCallback((next: AgentIdentityDto) => {
    const fresh = toDraft(next);
    setDto(next);
    setSaved(fresh);
    setDraft(fresh);
  }, []);

  async function save() {
    setBusy("save");
    setError(null);
    await saveAgentIdentity(slug, toInput(draft))
      .then((result) => {
        apply(result);
        setOutcome(result);
      })
      .catch((cause: unknown) => setError(errorText(cause)));
    setBusy(null);
  }

  async function avatar(op: () => Promise<AgentIdentityWriteDto>) {
    setBusy("avatar");
    setAvatarError(null);
    await op()
      .then((result) => {
        // The avatar has its own save path: keep unsaved text as typed.
        setDto(result);
        setOutcome(result);
      })
      .catch((cause: unknown) => setAvatarError(errorText(cause)));
    setBusy(null);
  }

  const disabled = busy !== null;
  const dropped = outcome?.dropped_boundary_presets ?? [];
  // A dismissed warning comes back once its conflict has cleared and returns.
  const stale = [...dismissed].filter(
    (id) => !warnings.some((warning) => warning.id === id),
  );
  if (stale.length > 0) {
    setDismissed(new Set([...dismissed].filter((id) => !stale.includes(id))));
  }

  const visibleWarnings = warnings.filter(
    (warning) => !dismissed.has(warning.id),
  );

  return (
    <>
      <div className="flex min-w-0 flex-wrap items-center justify-start gap-16">
        <Segmented
          aria-label={t("identity.heading")}
          value={section}
          options={SECTIONS.map((value) => ({
            value,
            label: t(`section.${value}`),
          }))}
          onChange={setSection}
        />
        <Hint>{t("identity.section_hint")}</Hint>
      </div>
      <div className="grid grid-cols-[minmax(0,1.7fr)_minmax(280px,1fr)] items-start gap-20">
        <div className="flex min-w-0 flex-col gap-16">
          {visibleWarnings.map((warning) => (
            <InlineNotice
              key={warning.id}
              tone="warn"
              title={t(`conflict.${snakeKey(warning.messageKey)}.title`, {
                directness: draft.persona.axes?.directness ?? 50,
              })}
              onDismiss={
                warning.severity === "hard"
                  ? () =>
                      setDismissed((current) =>
                        new Set(current).add(warning.id),
                      )
                  : undefined
              }
              dismissLabel={t("button.later")}
            >
              {t(`conflict.${snakeKey(warning.messageKey)}.body`)}
            </InlineNotice>
          ))}
          {section === "profile" && (
            <ProfileEditor
              dto={dto}
              form={draft.form}
              disabled={disabled}
              avatarBusy={busy === "avatar"}
              avatarError={avatarError}
              onForm={(change) =>
                setDraft((current) => ({
                  ...current,
                  form: { ...current.form, ...change },
                }))
              }
              onUpload={(file) =>
                void avatar(() => uploadAgentAvatar(slug, file))
              }
              onRemoveAvatar={() => void avatar(() => deleteAgentAvatar(slug))}
            />
          )}
          {section === "character" && (
            <CharacterEditor
              persona={draft.persona}
              instructions={draft.instructions}
              disabled={disabled}
              byAxis={byAxis}
              onPersona={(persona) =>
                setDraft((current) => ({ ...current, persona }))
              }
              onInstructions={(instructions) =>
                setDraft((current) => ({ ...current, instructions }))
              }
            />
          )}
          {section === "boundaries" && (
            <BoundariesEditor
              quality={draft.quality}
              customText={draft.customText}
              disabled={disabled}
              onQuality={(next) =>
                setDraft((current) => ({ ...current, quality: next }))
              }
              onCustomText={(customText) =>
                setDraft((current) => ({ ...current, customText }))
              }
            />
          )}
          {section === "prompt" && <PromptPreview dto={dto} dirty={dirty} />}
        </div>
        <div className="flex min-w-0 flex-col gap-16">
          {section === "character" && (
            <PersonaOverview persona={draft.persona} byAxis={byAxis} />
          )}
          <Pane title={t("identity.teams_title")} pad={16} gap={8}>
            <Stack>
              <span className="text-13 font-normal text-text">
                {outcome
                  ? t(`identity.republish.${outcome.republish}`)
                  : t("identity.teams_body")}
              </span>
              <Hint>{t("identity.teams_hint")}</Hint>
              <Hint>
                {t("identity.revision", { revision: dto.identity.revision })}
              </Hint>
            </Stack>
          </Pane>
          {dropped.length > 0 && (
            <InlineNotice
              tone="warn"
              title={t("identity.dropped_presets", {
                ids: dropped.join(", "),
              })}
            />
          )}
        </div>
      </div>
      {error && <ErrorBlock what={error} />}
      <div className="glass-lit flex flex-wrap items-center gap-12 rounded-12 border border-line-strong px-16 py-12 shadow-lit">
        {dirty ? (
          <Status tone="warn">{t("status.unsaved", { count: changes })}</Status>
        ) : (
          <Hint>{t("status.no_changes")}</Hint>
        )}
        <Spacer />
        <Button
          variant="ghost"
          disabled={!dirty || disabled}
          onClick={() => setDraft(saved)}
        >
          {t("button.discard")}
        </Button>
        <Button
          variant="primary"
          disabled={!dirty || colorInvalid}
          loading={busy === "save"}
          onClick={() => void save()}
        >
          {t("identity.save")}
        </Button>
      </div>
    </>
  );
}

export function IdentityTab({ slug }: { slug: string }) {
  const t = useTranslations("orchestrators");
  const errorText = useErrorText();
  const identity = useResource(() => getAgentIdentity(slug), [slug]);

  if (identity.error !== undefined && !identity.data) {
    return (
      <ErrorBlock
        title={t("identity.heading")}
        what={errorText(identity.error)}
        error={identity.error}
        onRetry={() => void identity.reload()}
      />
    );
  }
  if (!identity.data) return <Skeleton height={420} />;
  return <Editor key={slug} slug={slug} dto={identity.data} />;
}
