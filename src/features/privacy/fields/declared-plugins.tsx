"use client";

import { useTranslations } from "next-intl";

import {
  Button,
  Code,
  ConfirmAction,
  ErrorBlock,
  Hint,
  Pane,
  ResultReceipt,
  Stack,
  TextLink,
} from "@/components/ui";

import { fieldsHref } from "../paths";
import {
  acceptPluginDeclaration,
  type DeclaredAcceptResult,
  type DeclaredFieldRef,
  type DeclaredPlugin,
  skipsWithReason,
} from "./api";
import { scopeText, skipReasonCounts } from "./field-text";

/** The take-over of one plugin's declaration and what it did. */
export type DeclaredReceiptState = {
  pluginId: string;
  result: DeclaredAcceptResult;
};

function PluginCounts({ plugin }: { plugin: DeclaredPlugin }) {
  const t = useTranslations("privacy_fields");
  const parts = [
    t("declared.open", { count: plugin.open }),
    t("declared.needs_override", { count: plugin.needsOverride.length }),
    t("declared.needs_review", { count: plugin.needsReview.length }),
    t("declared.covered", { count: plugin.covered }),
    t("declared.withdrawn", { count: plugin.withdrawn }),
    t("declared.not_seen_yet", { count: plugin.notSeenYet }),
  ];
  return (
    <span className="text-12 text-meta tabular-nums">{parts.join(" · ")}</span>
  );
}

/** The fields a take-over applies, as the admin confirms them. */
function OpenFields({ fields }: { fields: readonly DeclaredFieldRef[] }) {
  const t = useTranslations("privacy_fields");
  return (
    <Stack gap={6}>
      <Hint>{t("declared.open_fields")}</Hint>
      <ul
        tabIndex={0}
        aria-label={t("declared.open_fields")}
        className="m-0 flex max-h-200 list-none flex-col gap-2 overflow-y-auto rounded-control border border-line bg-surface px-12 py-10"
      >
        {fields.map((field) => (
          <li key={field.id} className="text-12 text-meta">
            <Code size={12} color="text">
              {field.toolName}
            </Code>
            {" · "}
            {scopeText(field, t)}
            {" · "}
            <span className="font-mono text-text">{field.fieldPath}</span>
          </li>
        ))}
      </ul>
    </Stack>
  );
}

/** Declared fields a take-over leaves out, each with a jump to its row. */
function FieldJumps({
  hint,
  fields,
}: {
  hint: string;
  fields: readonly DeclaredFieldRef[];
}) {
  const t = useTranslations("privacy_fields");
  if (fields.length === 0) return null;
  return (
    <Stack gap={4}>
      <Hint>{hint}</Hint>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {fields.map((field) => (
          <li key={field.id} className="text-13">
            <TextLink
              icon="arrow-right"
              href={fieldsHref(field.status, field.toolName, field.id)}
            >
              <span className="font-mono">{field.fieldPath}</span>
              {" · "}
              {field.toolName} · {scopeText(field, t)}
            </TextLink>
          </li>
        ))}
      </ul>
    </Stack>
  );
}

function PluginRow({
  plugin,
  onAccepted,
}: {
  plugin: DeclaredPlugin;
  onAccepted: (state: DeclaredReceiptState) => void;
}) {
  const t = useTranslations("privacy_fields");
  const ids = plugin.openFields.map((field) => field.id);
  const accept = () =>
    acceptPluginDeclaration(plugin.pluginId, ids).then((result) => {
      onAccepted({ pluginId: plugin.pluginId, result });
      return result;
    });

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-16 border-b border-b-line px-16 py-14">
      <div className="flex min-w-0 flex-col gap-6">
        <code className="bg-transparent font-mono text-14 text-ink">
          {plugin.pluginId}
        </code>
        <PluginCounts plugin={plugin} />
        <FieldJumps
          hint={t("declared.needs_override_hint")}
          fields={plugin.needsOverride}
        />
        <FieldJumps
          hint={t("declared.needs_review_hint")}
          fields={plugin.needsReview}
        />
      </div>
      <div className="flex flex-col items-stretch gap-6">
        <ConfirmAction
          level={1}
          confirmVariant="primary"
          width={620}
          title={t("declared.confirm_title", { plugin: plugin.pluginId })}
          confirmLabel={t("declared.confirm", { count: ids.length })}
          onConfirm={accept}
          trigger={({ start, busy }) => (
            <Button
              size={32}
              variant="secondary"
              loading={busy}
              disabled={ids.length === 0}
              onClick={start}
            >
              {t("button.accept_declaration", { count: ids.length })}
            </Button>
          )}
        >
          <Stack>
            <span className="text-14 leading-[1.5] text-text">
              {t("declared.confirm_body", { count: ids.length })}
            </span>
            {plugin.needsOverride.length > 0 && (
              <Hint>
                {t("declared.confirm_personal", {
                  count: plugin.needsOverride.length,
                })}
              </Hint>
            )}
            {plugin.needsReview.length > 0 && (
              <Hint>
                {t("declared.confirm_review", {
                  count: plugin.needsReview.length,
                })}
              </Hint>
            )}
            <OpenFields fields={plugin.openFields} />
          </Stack>
        </ConfirmAction>
      </div>
    </div>
  );
}

export type DeclaredPluginsProps = {
  plugins: readonly DeclaredPlugin[] | undefined;
  error: unknown;
  onRetry: () => void;
  onAccepted: (state: DeclaredReceiptState) => void;
};

/**
 * Columns plugins declare not personal (ADR 0430 in the core). A declaration
 * is a proposal: nothing is released until the admin takes it over.
 */
export function DeclaredPlugins({
  plugins,
  error,
  onRetry,
  onAccepted,
}: DeclaredPluginsProps) {
  const t = useTranslations("privacy_fields");
  if (error != null && !plugins) {
    return (
      <ErrorBlock what={t("error.declared")} error={error} onRetry={onRetry} />
    );
  }
  if (!plugins || plugins.length === 0) return null;
  return (
    <Pane
      flush
      title={t("declared.title")}
      description={t("declared.description")}
    >
      {plugins.map((plugin) => (
        <PluginRow
          key={plugin.pluginId}
          plugin={plugin}
          onAccepted={onAccepted}
        />
      ))}
    </Pane>
  );
}

export type DeclaredReceiptProps = {
  receipt: DeclaredReceiptState;
  action?: React.ReactNode;
};

export function DeclaredReceipt({ receipt, action }: DeclaredReceiptProps) {
  const t = useTranslations("privacy_fields");
  const { result } = receipt;
  const personal = skipsWithReason(result, "personal");
  const review = skipsWithReason(result, "detector_hit");
  const notes = [
    personal > 0 ? t("declared.receipt_personal", { count: personal }) : null,
    review > 0 ? t("declared.receipt_review", { count: review }) : null,
    result.remaining > 0
      ? t("declared.receipt_remaining", { count: result.remaining })
      : null,
  ].filter((note): note is string => note !== null);
  return (
    <Pane pad={16}>
      <ResultReceipt
        label={t("declared.receipt_label", { plugin: receipt.pluginId })}
        applied={t("receipt.applied", { count: result.applied.length })}
        skipped={
          result.skipped.length > 0
            ? t("receipt.skipped", { count: result.skipped.length })
            : undefined
        }
        reasons={skipReasonCounts(result.skipped)}
        note={notes.length > 0 ? notes.join(" ") : undefined}
        action={action}
      />
    </Pane>
  );
}
