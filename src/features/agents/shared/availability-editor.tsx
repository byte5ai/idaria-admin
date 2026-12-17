"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Checkbox,
  Field,
  Hint,
  IconButton,
  Radio,
  RadioGroup,
  Row,
  Select,
  Stack,
  Status,
  TextInput,
  TextLink,
} from "@/components/ui";
import {
  groupPrincipal,
  personPrincipal,
  principalRef,
  typedPersonPrincipal,
} from "@/features/plugins/access-scopes";
import { DirectoryPersonSearch } from "@/features/plugins/directory-people";
import { listAllAdminUsers } from "@/features/shared/admin-users";
import { useHasCapability } from "@/lib/admin-capabilities-context";
import type { AgentAvailability } from "@/lib/core/agent-availability";
import { listConductorGroups } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import {
  audienceGap,
  type AudienceMode,
  audienceMode,
  withMode,
} from "./audience";
import { useChannelNames } from "./use-channel-names";

/** Someone who is in no list yet, by e-mail. */
function ByEmail({
  disabled,
  onAdd,
}: {
  disabled?: boolean;
  onAdd: (principal: string) => void;
}) {
  const t = useTranslations("agents_index");
  const [value, setValue] = useState("");
  const [invalid, setInvalid] = useState(false);

  function add() {
    const principal = typedPersonPrincipal(value);
    setInvalid(principal === null);
    if (principal === null) return;
    setValue("");
    onAdd(principal);
  }

  return (
    <Field
      label={t("availability.email")}
      error={invalid ? t("availability.email_invalid") : undefined}
    >
      <Row>
        <TextInput
          className="w-320"
          value={value}
          placeholder={t("availability.email_placeholder")}
          disabled={disabled}
          onChange={(event) => {
            setValue(event.target.value);
            setInvalid(false);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            add();
          }}
        />
        <Button disabled={disabled || value.trim() === ""} onClick={add}>
          {t("availability.add")}
        </Button>
      </Row>
    </Field>
  );
}

function People({
  principals,
  disabled,
  onChange,
}: {
  principals: readonly string[];
  disabled?: boolean;
  onChange: (next: string[]) => void;
}) {
  const t = useTranslations("agents_index");
  const directory = useHasCapability("entraDirectory");
  const users = useResource(() => listAllAdminUsers(), []);
  const groupList = useResource(() => listConductorGroups(), []);
  const [typing, setTyping] = useState(false);

  // The web chat knows a person by e-mail, and so does every channel that
  // verified it.
  const people = (users.data ?? [])
    .filter((user) => user.status === "active" && user.email)
    .map((user) => ({
      principal: `user:${user.email.toLowerCase()}`,
      name: user.display_name || user.email,
      email: user.email,
    }));
  const groups = (groupList.data?.groups ?? []).map((group) => ({
    principal: groupPrincipal(group.key),
    name: group.label || group.key,
  }));

  const options = [
    ...groups.map((group) => ({
      value: group.principal,
      label: group.name,
      text: group.name,
      description: t("availability.group"),
    })),
    ...people.map((person) => ({
      value: person.principal,
      label: person.name,
      text: `${person.name} ${person.email}`,
      description: person.email,
    })),
  ].filter((option) => !principals.includes(option.value));

  function describe(principal: string): { name: string; detail?: string } {
    const person = people.find((item) => item.principal === principal);
    if (person) return { name: person.name, detail: person.email };
    const ref = principalRef(principal);
    if (ref.kind === "group") {
      return {
        name:
          groups.find((item) => item.principal === principal)?.name ?? ref.key,
        detail: t("availability.group"),
      };
    }
    return { name: ref.kind === "person" ? ref.ref : ref.raw };
  }

  function add(principal: string) {
    if (!principals.includes(principal)) onChange([...principals, principal]);
  }

  // Nothing to pick from: the e-mail field is then the way in.
  const listed = directory || options.length > 0;
  const failed = users.error !== undefined || groupList.error !== undefined;

  return (
    <Stack gap={12}>
      {principals.length > 0 && (
        <ul className="m-0 flex max-w-[520px] list-none flex-col rounded-control border border-line p-0">
          {principals.map((principal) => {
            const { name, detail } = describe(principal);
            return (
              <li
                key={principal}
                className="flex items-center justify-between gap-12 border-b border-b-line py-6 pr-6 pl-12 last:border-b-0"
              >
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-14 text-ink">{name}</span>
                  {detail && (
                    <span className="truncate text-12 text-meta">{detail}</span>
                  )}
                </span>
                <IconButton
                  icon="x"
                  size={26}
                  label={t("availability.remove", { principal: name })}
                  disabled={disabled}
                  onClick={() =>
                    onChange(principals.filter((item) => item !== principal))
                  }
                />
              </li>
            );
          })}
        </ul>
      )}
      {directory && (
        <div className="w-320">
          <DirectoryPersonSearch
            exclude={[]}
            hide={(person) => {
              const principal = personPrincipal(person);
              // Without an e-mail there is nothing to name the person by.
              return principal === null || principals.includes(principal);
            }}
            disabled={disabled}
            onPick={(person) => {
              const principal = personPrincipal(person);
              if (principal) add(principal);
            }}
          />
        </div>
      )}
      {options.length > 0 && (
        <Select
          className="w-320"
          searchable
          aria-label={t("availability.pick")}
          placeholder={t("availability.pick")}
          value=""
          options={options}
          disabled={disabled}
          onChange={add}
        />
      )}
      {failed && <Hint>{t("availability.list_failed")}</Hint>}
      {typing || (!listed && !users.loading && !groupList.loading) ? (
        <ByEmail disabled={disabled} onAdd={add} />
      ) : (
        listed && (
          <div>
            <TextLink disabled={disabled} onClick={() => setTyping(true)}>
              {t("availability.by_email")}
            </TextLink>
          </div>
        )
      )}
    </Stack>
  );
}

/**
 * Spec 2042: who may reach an agent and where. One question each: everyone,
 * some or nobody; every channel or a few. Controlled: the caller saves.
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
  const { types, nameOf } = useChannelNames();
  // „Some“ without a name yet looks like „nobody“ in what is stored.
  const [mode, setMode] = useState<AudienceMode>(() => audienceMode(value));
  const [kept, setKept] = useState<readonly string[]>(value.principals);
  const gap = audienceGap(value, mode);
  const stored = value.channels ?? [];
  const channels = [...new Set([...types, ...stored])];

  return (
    <Stack gap={24}>
      <Stack gap={12}>
        <RadioGroup
          label={t("availability.who")}
          value={mode}
          disabled={disabled}
          onChange={(next) => {
            setMode(next as AudienceMode);
            onChange(withMode(value, next as AudienceMode, kept));
          }}
        >
          <Radio value="everyone" label={t("availability.everyone")} />
          <Radio value="nobody" label={t("availability.nobody")} />
          <Radio value="some" label={t("availability.some")} />
        </RadioGroup>
        {mode === "some" && (
          <div className="flex flex-col gap-12 pl-28">
            <People
              principals={value.principals}
              disabled={disabled}
              onChange={(principals) => {
                setKept(principals);
                onChange({ ...value, principals });
              }}
            />
            {gap === "people" && (
              <Status tone="warn">{t("availability.gap_people")}</Status>
            )}
          </div>
        )}
      </Stack>
      {/* With the web chat alone there is nothing to choose. */}
      {mode !== "nobody" && (channels.length > 1 || value.channels) && (
        <Stack gap={12}>
          <RadioGroup
            label={t("availability.where")}
            value={value.channels === null ? "all" : "some"}
            disabled={disabled}
            onChange={(next) =>
              onChange({ ...value, channels: next === "all" ? null : channels })
            }
          >
            <Radio value="all" label={t("availability.all_channels")} />
            <Radio value="some" label={t("availability.some_channels")} />
          </RadioGroup>
          {value.channels !== null && (
            <div className="flex flex-col gap-10 pl-28">
              {channels.map((type) => (
                <Checkbox
                  key={type}
                  checked={stored.includes(type)}
                  disabled={disabled}
                  label={nameOf(type)}
                  onChange={(event) =>
                    onChange({
                      ...value,
                      channels: event.target.checked
                        ? [...stored, type]
                        : stored.filter((item) => item !== type),
                    })
                  }
                />
              ))}
              {gap === "channels" && (
                <Status tone="warn">{t("availability.gap_channels")}</Status>
              )}
            </div>
          )}
        </Stack>
      )}
    </Stack>
  );
}
