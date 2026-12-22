"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import {
  Code,
  EmptyState,
  Field,
  Hint,
  Pane,
  Select,
  Stack,
  Status,
  TextLink,
} from "@/components/ui";
import { cn } from "@/lib/cn";
import type { TemplateSlotDef } from "@/lib/core/builder-types";

import { slotFilled } from "../slot-filled";
import { useWorkspace } from "../workspace-context";
import { Disclosure } from "./shared";
import { SlotCodeEditor } from "./slot-code-editor";

function SlotChecklist({
  active,
  onOpen,
}: {
  active: string;
  onOpen: (key: string) => void;
}) {
  const t = useTranslations("builder.editor");
  const { draft, templateSlots, sendToBuilder, readOnly } = useWorkspace();
  const missing = templateSlots.filter(
    (slot) => slot.required && !slotFilled(draft.slots[slot.key]),
  );

  const ask = (slot: TemplateSlotDef) =>
    sendToBuilder(
      slot.description
        ? t("slot.prompt_with_description", {
            key: slot.key,
            file: slot.target_file,
            description: slot.description,
          })
        : t("slot.prompt", { key: slot.key, file: slot.target_file }),
      "prefill",
    );

  if (templateSlots.length === 0) return null;

  return (
    <Pane pad={16}>
      <Disclosure
        key={missing.length > 0 ? "missing" : "complete"}
        defaultOpen={missing.length > 0}
        label={t("slot.checklist")}
        aside={
          missing.length > 0 ? (
            <Status tone="warn" size={12}>
              {t("slot.missing", { count: missing.length })}
            </Status>
          ) : (
            <Status tone="ok" size={12}>
              {t("slot.complete")}
            </Status>
          )
        }
      >
        <ul className="m-0 flex list-none flex-col p-0">
          {templateSlots.map((slot) => {
            const filled = slotFilled(draft.slots[slot.key]);
            return (
              <li
                key={slot.key}
                className={cn(
                  "flex min-w-0 flex-wrap items-center justify-between gap-12 border-b border-b-line py-8 last:border-b-0",
                  slot.key === active && "bg-lit",
                )}
              >
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <span className="flex flex-wrap items-baseline gap-10">
                    {filled ? (
                      <TextLink onClick={() => onOpen(slot.key)}>
                        <Code>{slot.key}</Code>
                      </TextLink>
                    ) : (
                      <Code color="text">{slot.key}</Code>
                    )}
                    <Code size={12} color="meta">
                      {slot.target_file}
                    </Code>
                  </span>
                  {slot.description && <Hint>{slot.description}</Hint>}
                </div>
                {filled ? (
                  <Status tone="ok" size={12}>
                    {t("slot.filled")}
                  </Status>
                ) : (
                  <span className="flex flex-wrap items-center gap-12">
                    <Status tone={slot.required ? "warn" : "rest"} size={12}>
                      {slot.required
                        ? t("slot.empty_required")
                        : t("slot.empty_optional")}
                    </Status>
                    <TextLink disabled={readOnly} onClick={() => ask(slot)}>
                      {t("slot.ask_builder")}
                    </TextLink>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </Disclosure>
    </Pane>
  );
}

export function SlotsSection() {
  const t = useTranslations("builder.editor");
  const { draft, templateSlots, build } = useWorkspace();
  const slotKeys = useMemo(
    () => Object.keys(draft.slots).sort(),
    [draft.slots],
  );
  const [picked, setPicked] = useState("");
  const active = slotKeys.includes(picked) ? picked : (slotKeys[0] ?? "");
  const targetFile = templateSlots.find(
    (slot) => slot.key === active,
  )?.target_file;
  const errors = useMemo(
    () =>
      build.phase === "failed" && targetFile
        ? build.errors.filter((row) => row.file === targetFile)
        : [],
    [build, targetFile],
  );

  return (
    <Stack gap={16}>
      <SlotChecklist active={active} onOpen={setPicked} />
      {slotKeys.length === 0 ? (
        <EmptyState
          title={t("slot.title")}
          message={t("slot.none")}
          hint={t("slot.none_hint")}
        />
      ) : (
        <Pane pad={16} title={t("slot.title")} description={t("slot.autosave")}>
          <Stack>
            <Field label={t("slot.pick")}>
              <Select
                searchable={slotKeys.length > 8}
                value={active}
                options={slotKeys.map((key) => ({
                  value: key,
                  label: key,
                  mono: true,
                }))}
                onChange={setPicked}
              />
            </Field>
            <SlotCodeEditor
              key={active}
              saveButton
              slotKey={active}
              height={480}
              errors={errors}
              label={
                targetFile ? (
                  <Code size={12} color="meta">
                    {targetFile}
                  </Code>
                ) : (
                  t("slot.no_target")
                )
              }
            />
          </Stack>
        </Pane>
      )}
    </Stack>
  );
}
