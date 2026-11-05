"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  ErrorBlock,
  Field,
  Hint,
  Pane,
  Stack,
  TextInput,
} from "@/components/ui";
import {
  getAgentTeamsTargets,
  provisionAgentTeamsIdentity,
} from "@/lib/core/agents";
import {
  classifyKnownTeamsTarget,
  isSubmittableTarget,
} from "@/lib/core/teams-install-target";
import { useResource } from "@/lib/use-resource";

import { useErrorText } from "../shared/use-error-text";
import { type TeamsTarget, TeamsTargetField } from "./teams-target-field";

const BOT_SLUG = /^[a-z0-9][a-z0-9-]{0,62}$/;

/** First run, or the same form without slug and name after a reset. */
export function TeamsCreatePane({
  slug,
  retarget,
  running,
  onStarted,
}: {
  slug: string;
  retarget: boolean;
  running: boolean;
  onStarted: () => Promise<void>;
}) {
  const t = useTranslations("orchestrators");
  const errorText = useErrorText("teams_identity.route_errors");
  const targets = useResource(() => getAgentTeamsTargets(slug), [slug]);
  const [botSlug, setBotSlug] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [target, setTarget] = useState<TeamsTarget>({ id: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const classified = classifyKnownTeamsTarget(target.id, target.known);
  const slugInvalid = botSlug.trim() !== "" && !BOT_SLUG.test(botSlug.trim());
  const ready = isSubmittableTarget(classified) && !slugInvalid && !running;

  async function start() {
    setBusy(true);
    setError(null);
    await provisionAgentTeamsIdentity(slug, {
      ...(botSlug.trim() && !retarget ? { bot_slug: botSlug.trim() } : {}),
      ...(displayName.trim() && !retarget
        ? { display_name: displayName.trim() }
        : {}),
      team_id: target.id.trim(),
      ...(target.known ? { target_kind: target.known.kind } : {}),
    })
      .then(() => onStarted())
      .catch((cause: unknown) => setError(errorText(cause)));
    setBusy(false);
  }

  return (
    <Pane
      title={t(
        retarget ? "teams_identity.retarget.heading" : "teams.create_title",
      )}
      description={t("teams.chain_description")}
      pad={20}
      gap={16}
    >
      <Stack gap={16}>
        <Hint>
          {t(
            retarget
              ? running
                ? "teams_identity.retarget.running_hint"
                : "teams_identity.retarget.hint"
              : "teams_identity.create_hint",
          )}
        </Hint>
        {!retarget && (
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-16">
            <Field
              label={t("teams_identity.field_bot_slug")}
              qualifier={t("label.optional")}
              hint={t("teams_identity.field_bot_slug_hint")}
              error={slugInvalid ? t("teams.bot_slug_invalid") : undefined}
            >
              <TextInput
                mono
                maxLength={63}
                value={botSlug}
                onChange={(event) => setBotSlug(event.target.value)}
              />
            </Field>
            <Field
              label={t("teams_identity.field_display_name")}
              qualifier={t("label.optional")}
              hint={t("teams_identity.field_display_name_hint")}
            >
              <TextInput
                maxLength={120}
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
              />
            </Field>
          </div>
        )}
        <TeamsTargetField
          targets={targets.data}
          loading={targets.loading}
          value={target}
          disabled={busy || running}
          onChange={setTarget}
        />
        {targets.error !== undefined && !targets.data && (
          <Hint>{t("teams.targets_unavailable")}</Hint>
        )}
        {error && <ErrorBlock what={error} />}
        <div>
          <Button
            variant="primary"
            disabled={!ready}
            loading={busy}
            onClick={() => void start()}
          >
            {t("teams_identity.submit")}
          </Button>
        </div>
      </Stack>
    </Pane>
  );
}
