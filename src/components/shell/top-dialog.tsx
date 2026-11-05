"use client";

import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";

import { useExitPresence } from "@/components/ui/use-exit-presence";
import { cn } from "@/lib/cn";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * The top layer for the palette and the account panel. Same page behind it as
 * `Modal`, but without the dialog surface: those two bring their own.
 */
export function TopDialog({
  open,
  onClose,
  label,
  exitMs = 0,
  className,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  /** Stays on screen this long after closing, for its exit motion. */
  exitMs?: number;
  /** Places the content; a click beside it closes. */
  className?: string;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const shown = useExitPresence(open, exitMs);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!shown || !dialog) return undefined;
    const previous = document.activeElement as HTMLElement | null;
    dialog.showModal();
    return () => {
      dialog.close();
      previous?.focus();
    };
  }, [shown]);

  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key !== "Tab") return;
    const focusable = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE),
    ).filter((element) => element.offsetParent !== null);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) {
      event.preventDefault();
      return;
    }
    const current = document.activeElement;
    if (event.shiftKey && current === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && current === last) {
      event.preventDefault();
      first.focus();
    }
  };

  if (!shown) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-label={label}
      data-motion={exitMs > 0 ? (open ? "in" : "out") : undefined}
      onKeyDown={onKeyDown}
      onCancel={(event) => {
        event.preventDefault();
        onCloseRef.current();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onCloseRef.current();
      }}
      className={cn(
        "fixed inset-0 m-0 flex h-full max-h-none w-full max-w-none overflow-y-auto bg-transparent backdrop:bg-ground backdrop:opacity-[calc(1-var(--opacity-backdrop))]",
        className,
      )}
    >
      {children}
    </dialog>
  );
}
