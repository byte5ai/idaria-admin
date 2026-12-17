"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Hint, InlineNotice, Stack, TextLink } from "@/components/ui";
import { channelTypeLabel } from "@/features/agents/shared/agent-format";
import {
  deviatingChannels,
  type DisclosureHealthDto,
  frequencyDeviates,
} from "@/lib/core/disclosure";

/** Says where replies are marked differently than delivered (AI Act). */
export function DisclosureNotice({
  posture,
}: {
  posture: DisclosureHealthDto;
}) {
  const t = useTranslations("channels");
  const [open, setOpen] = useState(false);
  const levels = deviatingChannels(posture);
  const lines = levels.map(
    ([channel, level]) =>
      `${channelTypeLabel(channel)} ${t(`routing.disclosure.uses.${level}`)}.`,
  );

  return (
    <InlineNotice
      tone="info"
      title={t("routing.disclosure.heading")}
      actions={
        <TextLink icon="arrow-right" onClick={() => setOpen((value) => !value)}>
          {t("page.disclosure_details")}
        </TextLink>
      }
    >
      <Stack gap={6}>
        {frequencyDeviates(posture) && posture.frequency && (
          <span>
            {t("routing.disclosure.frequency", {
              frequency: t(
                `routing.disclosure.frequency_value.${posture.frequency}`,
              ),
            })}
          </span>
        )}
        <span>
          {lines.join(" ")} {t("routing.disclosure.note")}
        </span>
        {open && posture.inertOverrides.length > 0 && (
          <Hint>
            {t("routing.disclosure.inert", {
              channels: posture.inertOverrides.join(", "),
            })}
          </Hint>
        )}
        {open &&
          posture.warnings.map((warning) => (
            <Hint key={warning}>{warning}</Hint>
          ))}
      </Stack>
    </InlineNotice>
  );
}
