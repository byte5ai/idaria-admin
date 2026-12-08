"use client";

import { useFormatter, useTranslations } from "next-intl";

import { Button, Code, ConfirmAction, Hint, Stack } from "@/components/ui";
import type { FieldClassificationItem } from "@/lib/core/api";

import { personalReasons, reasonText } from "./field-text";

export type OverrideActionProps = {
  item: FieldClassificationItem;
  disabled?: boolean;
  /** Rejecting keeps the dialog open and shows the error in it. */
  onOverride: (item: FieldClassificationItem) => Promise<unknown>;
};

/**
 * "Release anyway" (ADR 0430 in the core): releases a field the classifier
 * rates personal. Level 2: the admin confirms having checked the column.
 */
export function OverrideAction({
  item,
  disabled = false,
  onOverride,
}: OverrideActionProps) {
  const t = useTranslations("privacy_fields");
  const format = useFormatter();
  const reasons = personalReasons(item);

  return (
    <ConfirmAction
      level={2}
      tone="warn"
      width={620}
      title={t("override.title", { field: item.fieldPath })}
      confirmLabel={t("override.confirm")}
      acknowledgeLabel={t("override.acknowledge")}
      onConfirm={() => onOverride(item)}
      trigger={({ start, busy }) => (
        <Button
          size={32}
          variant="ghost"
          icon="warning"
          loading={busy}
          disabled={disabled}
          onClick={start}
        >
          {t("button.override")}
        </Button>
      )}
    >
      <Stack gap={8}>
        <span className="text-14 leading-[1.5] text-text">
          {reasons.length > 0
            ? t("override.rated_personal")
            : t("override.rated_personal_no_reason")}
        </span>
        {reasons.length > 0 && (
          <ul className="m-0 flex list-disc flex-col gap-2 pl-18">
            {reasons.map((reason, index) => (
              <li
                key={`${reason.code}-${index}`}
                className="text-13 leading-[1.45] text-text"
              >
                {reasonText(reason, t, format)}
              </li>
            ))}
          </ul>
        )}
        <span className="text-14 leading-[1.5] text-text">
          {t("override.body")}
        </span>
        <span className="text-12 text-meta">
          {t("field.writes")}{" "}
          <Code size={12} color="text">
            {item.configEntry}
          </Code>
        </span>
        <Hint>{t("override.still_masked")}</Hint>
      </Stack>
    </ConfirmAction>
  );
}
