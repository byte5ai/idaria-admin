"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  ErrorBlock,
  Field,
  Hint,
  IconButton,
  ListRow,
  Stack,
  TextInput,
} from "@/components/ui";

import { addMemoryOwner, removeMemoryOwner } from "../knowledge-api";
import { CharCount } from "../shared/char-count";
import { useUserNames } from "../shared/use-user-names";
import { LIMIT } from "./memory-kinds";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type MemoryOwnersProps = {
  memoryId: string;
  owners: readonly string[];
  /** Owners changed: the audit trail has a new line. */
  onChanged: (owners: string[]) => void;
};

/** Add and remove owners. Removing is immediate; the audit keeps the trail. */
export function MemoryOwners({
  memoryId,
  owners,
  onChanged,
}: MemoryOwnersProps) {
  const t = useTranslations("memories");
  const nameOf = useUserNames();
  const [candidate, setCandidate] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(undefined);

  const trimmed = candidate.trim();
  const invalid = trimmed.length > 0 && !UUID.test(trimmed);
  const reasonText = reason.trim() || undefined;

  const apply = async (run: () => Promise<{ owners: string[] }>) => {
    setBusy(true);
    setError(undefined);
    await run()
      .then((res) => {
        onChanged(res.owners);
        setCandidate("");
        setReason("");
        return res;
      })
      .catch((cause: unknown) => setError(cause));
    setBusy(false);
  };

  return (
    <Stack>
      {owners.length === 0 ? (
        <Hint>{t("owner.none")}</Hint>
      ) : (
        <div>
          {owners.map((id) => {
            const name = nameOf(id);
            return (
              <ListRow
                key={id}
                title={name ?? <Code>{id}</Code>}
                subtitle={
                  name ? (
                    <Code size={12} color="meta">
                      {id}
                    </Code>
                  ) : undefined
                }
                trailing={
                  <IconButton
                    icon="x"
                    size={26}
                    label={t("owner.remove", { id: name ?? id })}
                    disabled={busy}
                    onClick={() =>
                      void apply(() =>
                        removeMemoryOwner(memoryId, id, reasonText),
                      )
                    }
                  />
                }
              />
            );
          })}
        </div>
      )}
      <Field
        label={t("owner.add_label")}
        hint={t("owner.add_hint")}
        error={invalid ? t("owner.invalid_id") : undefined}
      >
        <TextInput
          mono
          value={candidate}
          autoComplete="off"
          spellCheck={false}
          disabled={busy}
          onChange={(event) => setCandidate(event.target.value)}
        />
      </Field>
      <Field
        label={t("field.audit_reason")}
        aside={<CharCount value={reason} max={LIMIT.reason} />}
      >
        <TextInput
          value={reason}
          maxLength={LIMIT.reason}
          disabled={busy}
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>
      <div>
        <Button
          size={32}
          icon="plus"
          loading={busy}
          disabled={trimmed.length === 0 || invalid}
          onClick={() =>
            void apply(() => addMemoryOwner(memoryId, trimmed, reasonText))
          }
        >
          {t("owner.add")}
        </Button>
      </div>
      {error !== undefined && (
        <ErrorBlock error={error} what={ownerError(error, t)} />
      )}
    </Stack>
  );
}

function ownerError(
  error: unknown,
  t: ReturnType<typeof useTranslations<"memories">>,
): string | undefined {
  const code = (error as { code?: string | null }).code;
  if (code === "memory.cannot_remove_last_owner") return t("error.last_owner");
  if (code === "memory.not_an_owner") return t("error.not_an_owner");
  if (code === "memory.not_found") return t("error.not_found");
  return undefined;
}
