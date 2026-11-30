"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Field,
  Hint,
  IconButton,
  Mono,
  Stack,
  Status,
  Switch,
  TextInput,
} from "@/components/ui";
import {
  type AgentAvailability,
  isPrincipal,
  reachesAnybody,
} from "@/lib/core/agent-availability";

import { channelList } from "./availability";

/**
 * Spec 2042: who may reach an agent. Everyone, or the listed users and roles;
 * in every channel or only some. A new agent reaches nobody. Controlled: the
 * caller saves.
 */
export function AvailabilityEditor({
  value,
  onChange,
  disabled,
}: {
  value: AgentAvailability;
  onChange: (next: AgentAvailability) => void;
  disabled?: boolean;
}) {
  const t = useTranslations("agents_index");
  const [channelsText, setChannelsText] = useState(
    (value.channels ?? []).join(", "),
  );
  const [principal, setPrincipal] = useState("");
  const [invalid, setInvalid] = useState(false);

  function addPrincipal() {
    const next = principal.trim();
    if (!isPrincipal(next)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setPrincipal("");
    if (value.principals.includes(next)) return;
    onChange({ ...value, principals: [...value.principals, next] });
  }

  return (
    <Stack>
      <span className="text-13 font-medium text-meta">
        {t("availability.legend")}
      </span>
      <Switch
        label={t("availability.everyone")}
        checked={value.everyone}
        disabled={disabled}
        onChange={(everyone) => onChange({ ...value, everyone })}
      />
      {!value.everyone && (
        <Stack gap={8}>
          <Hint>{t("availability.principals_hint")}</Hint>
          {value.principals.length > 0 && (
            <div className="flex flex-wrap gap-8">
              {value.principals.map((entry) => (
                <span
                  key={entry}
                  className="inline-flex items-center gap-4 rounded-control border border-line py-2 pr-2 pl-10"
                >
                  <Mono size={12} color="text">
                    {entry}
                  </Mono>
                  <IconButton
                    icon="x"
                    size={26}
                    label={t("availability.remove", { principal: entry })}
                    disabled={disabled}
                    onClick={() =>
                      onChange({
                        ...value,
                        principals: value.principals.filter(
                          (item) => item !== entry,
                        ),
                      })
                    }
                  />
                </span>
              ))}
            </div>
          )}
          <div className="flex min-w-0 items-start gap-8">
            <div className="min-w-0 flex-1">
              <Field
                label=""
                error={invalid ? t("availability.invalid") : undefined}
              >
                <TextInput
                  mono
                  aria-label={t("availability.principal")}
                  placeholder={t("availability.principal_placeholder")}
                  value={principal}
                  disabled={disabled}
                  onChange={(event) => {
                    setPrincipal(event.target.value);
                    setInvalid(false);
                  }}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter") return;
                    event.preventDefault();
                    addPrincipal();
                  }}
                />
              </Field>
            </div>
            <Button
              disabled={disabled || principal.trim() === ""}
              onClick={addPrincipal}
            >
              {t("availability.add")}
            </Button>
          </div>
        </Stack>
      )}
      <Switch
        label={t("availability.restrict_channels")}
        checked={value.channels !== null}
        disabled={disabled}
        onChange={(restrict) =>
          onChange({
            ...value,
            channels: restrict ? channelList(channelsText) : null,
          })
        }
      />
      {value.channels !== null && (
        <Field label={t("availability.channels")}>
          <TextInput
            mono
            value={channelsText}
            placeholder={t("availability.channels_placeholder")}
            disabled={disabled}
            onChange={(event) => {
              setChannelsText(event.target.value);
              onChange({ ...value, channels: channelList(event.target.value) });
            }}
          />
        </Field>
      )}
      {!reachesAnybody(value) && (
        <Status tone="warn">{t("availability.reaches_nobody")}</Status>
      )}
    </Stack>
  );
}
