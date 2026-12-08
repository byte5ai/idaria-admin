"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";

import { Button } from "./button";
import { Checkbox } from "./checkbox";
import { ErrorBlock } from "./error-block";
import { Field } from "./field";
import { Stack } from "./layout";
import { Modal, ModalPanel, type ModalWidth } from "./modal";
import type { SignTone } from "./status";
import { TextInput } from "./text-input";
import { UndoToast } from "./undo-toast";

export type ConfirmLevel = 0 | 1 | 2 | 3;

type ConfirmContent = {
  title: ReactNode;
  /** Sign in the title: `warn` for big consequences, `down` for irreversible. */
  tone?: SignTone;
  /** What is lost and how many it hits. */
  children?: ReactNode;
  /** The button says what happens, never „OK“. */
  confirmLabel: ReactNode;
  /** Overrides „Abbrechen“. */
  cancelLabel?: ReactNode;
  /** Red text by default. `primary` for cost warnings, nothing is lost there. */
  confirmVariant?: "danger" | "primary";
  /** Level 2 and 3: text of the „Ich verstehe“ box. */
  acknowledgeLabel?: ReactNode;
  /** Level 3: the exact text to type. */
  typeValue?: string;
  /** Level 3: label of the text field. */
  typeLabel?: ReactNode;
  width?: ModalWidth;
  /** Shows a refusal in the feature's own words; `ErrorBlock` by default. */
  renderError?: (error: unknown) => ReactNode;
};

export type ConfirmPanelProps = ConfirmContent & {
  level: 1 | 2 | 3;
  busy?: boolean;
  error?: unknown;
  onConfirm?: () => void;
  onCancel?: () => void;
  /** Initial check box state, for static rendering. */
  defaultAcknowledged?: boolean;
  /** Initial text, for static rendering. */
  defaultTyped?: string;
  /** Shows the type field focused, for static rendering. */
  focused?: boolean;
  /** Renders with its own dialog role, outside of a modal. */
  standalone?: boolean;
};

function useConfirmGate(
  level: 1 | 2 | 3,
  typeValue: string | undefined,
  defaultAcknowledged: boolean,
  defaultTyped: string,
) {
  const [acknowledged, setAcknowledged] = useState(defaultAcknowledged);
  const [typed, setTyped] = useState(defaultTyped);
  const ready =
    (level < 2 || acknowledged) && (level < 3 || typed === typeValue);
  return { acknowledged, setAcknowledged, typed, setTyped, ready };
}

function defaultError(error: unknown): ReactNode {
  return <ErrorBlock error={error} />;
}

function ConfirmFields({
  level,
  body,
  error,
  acknowledgeLabel,
  typeLabel,
  focused,
  gate,
  renderError = defaultError,
}: {
  level: 1 | 2 | 3;
  body: ReactNode;
  error: unknown;
  renderError?: (error: unknown) => ReactNode;
  acknowledgeLabel: ReactNode;
  typeLabel: ReactNode;
  focused: boolean | undefined;
  gate: ReturnType<typeof useConfirmGate>;
}) {
  const fields = (
    <>
      {body}
      {level >= 2 && (
        <Checkbox
          label={acknowledgeLabel}
          checked={gate.acknowledged}
          onChange={(event) => gate.setAcknowledged(event.target.checked)}
        />
      )}
      {level === 3 && (
        <Field label={typeLabel}>
          <TextInput
            mono
            focused={focused}
            value={gate.typed}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => gate.setTyped(event.target.value)}
          />
        </Field>
      )}
      {Boolean(error) && renderError(error)}
    </>
  );
  return level === 1 && !error ? fields : <Stack>{fields}</Stack>;
}

function useConfirm({
  level,
  title,
  tone,
  children,
  confirmLabel,
  cancelLabel,
  confirmVariant = "danger",
  acknowledgeLabel,
  typeValue,
  typeLabel,
  width,
  renderError,
  busy,
  error,
  onConfirm,
  onCancel,
  defaultAcknowledged = false,
  defaultTyped = "",
  focused,
}: ConfirmPanelProps) {
  const t = useTranslations("global");
  const gate = useConfirmGate(
    level,
    typeValue,
    defaultAcknowledged,
    defaultTyped,
  );
  return {
    panel: { title, tone, width },
    footer: (
      <>
        <Button variant="ghost" disabled={busy} onClick={onCancel}>
          {cancelLabel ?? t("button.cancel")}
        </Button>
        <Button
          variant={confirmVariant}
          loading={busy}
          disabled={!gate.ready}
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
      </>
    ),
    body: (
      <ConfirmFields
        level={level}
        body={children}
        error={error}
        acknowledgeLabel={acknowledgeLabel}
        typeLabel={typeLabel}
        focused={focused}
        gate={gate}
        renderError={renderError}
      />
    ),
  };
}

/** Confirmation surface for levels 1 to 3, in the page flow. */
export function ConfirmPanel({ standalone, ...props }: ConfirmPanelProps) {
  const { panel, footer, body } = useConfirm(props);
  return (
    <ModalPanel
      {...panel}
      footer={footer}
      role={standalone ? "dialog" : undefined}
      aria-label={
        standalone && typeof props.title === "string" ? props.title : undefined
      }
    >
      {body}
    </ModalPanel>
  );
}

function ConfirmModal({
  onClose,
  ...props
}: ConfirmPanelProps & { onClose?: () => void }) {
  const { panel, footer, body } = useConfirm(props);
  return (
    <Modal open onClose={onClose} {...panel} footer={footer}>
      {body}
    </Modal>
  );
}

export type ConfirmDialogProps = ConfirmPanelProps & {
  open: boolean;
  onClose?: () => void;
};

/**
 * Controlled confirmation for a question the code asks, not a control: the
 * caller opens it (e.g. after a refusal of the server) and answers through
 * `onConfirm` and `onCancel`. Each opening starts with a clean gate.
 */
export function ConfirmDialog({ open, ...props }: ConfirmDialogProps) {
  if (!open) return null;
  return <ConfirmModal {...props} />;
}

export type ConfirmActionProps = ConfirmContent & {
  /**
   * 0: runs at once and offers undo.
   * 1: one question. 2: plus „ich verstehe“. 3: plus typing the name.
   */
  level: ConfirmLevel;
  /** The control that starts the action. */
  trigger: (control: { start: () => void; busy: boolean }) => ReactNode;
  /** Rejecting keeps the dialog open and shows the error in it. */
  onConfirm: () => Promise<unknown>;
  /** Level 0: message of the undo toast. */
  doneMessage?: ReactNode;
  /** Level 0: the way back. */
  onUndo?: () => void | Promise<unknown>;
};

/** One form for every safeguard. The level follows what is lost. */
export function ConfirmAction({
  level,
  trigger,
  onConfirm,
  doneMessage,
  onUndo,
  ...content
}: ConfirmActionProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(undefined);
  const [toast, setToast] = useState(false);

  const run = async () => {
    setBusy(true);
    setError(undefined);
    await onConfirm()
      .then((result) => {
        setOpen(false);
        if (level === 0) setToast(true);
        return result;
      })
      .catch((cause: unknown) => {
        if (level === 0) setOpen(false);
        setError(cause);
      });
    setBusy(false);
  };

  const start = () => {
    if (level === 0) {
      void run();
      return;
    }
    setError(undefined);
    setOpen(true);
  };

  const undo = () => {
    setToast(false);
    void onUndo?.();
  };

  return (
    <>
      {trigger({ start, busy })}
      {level > 0 && open && (
        <ConfirmModal
          {...content}
          level={level as 1 | 2 | 3}
          busy={busy}
          error={error}
          onClose={busy ? undefined : () => setOpen(false)}
          onCancel={() => setOpen(false)}
          onConfirm={() => void run()}
        />
      )}
      {toast && (
        <UndoToast
          floating
          message={doneMessage}
          onUndo={onUndo ? undo : undefined}
          onExpire={() => setToast(false)}
        />
      )}
      {level === 0 &&
        Boolean(error) &&
        (content.renderError ?? defaultError)(error)}
    </>
  );
}
