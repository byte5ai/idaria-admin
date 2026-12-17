"use client";

import { useTranslations } from "next-intl";
import {
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import { Button, Hint, Icon, Stack, TextInput } from "@/components/ui";
import { cn } from "@/lib/cn";
import { ApiError } from "@/lib/core/api";

export type SaveState =
  | { kind: "idle" }
  | { kind: "dirty" }
  | { kind: "saving" }
  | { kind: "saved" }
  | { kind: "error"; message: string };

/** `code: message`, the form the catalog asks for on save errors. */
export function errorText(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code && err.serverMessage) {
      return `${err.code}: ${err.serverMessage}`;
    }
    return err.serverMessage ?? err.code ?? err.message;
  }
  return err instanceof Error ? err.message : String(err);
}

const SAVED_VISIBLE_MS = 1200;

export function useSaveState() {
  const [state, setState] = useState<SaveState>({ kind: "idle" });
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  /** Runs one write and reflects it. Resolves to whether it went through. */
  const track = useCallback(async (run: () => Promise<unknown>) => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    setState({ kind: "saving" });
    return await run()
      .then(() => {
        setState({ kind: "saved" });
        timer.current = window.setTimeout(() => {
          setState((s) => (s.kind === "saved" ? { kind: "idle" } : s));
        }, SAVED_VISIBLE_MS);
        return true;
      })
      .catch((err: unknown) => {
        setState({ kind: "error", message: errorText(err) });
        return false;
      });
  }, []);

  return { state, setState, track };
}

/** Quiet status line next to a form: speichert, gespeichert, Fehler. */
export function SaveStatus({
  state,
  idle,
}: {
  state: SaveState;
  /** Shown while nothing happens, for places that always carry a status. */
  idle?: ReactNode;
}) {
  const t = useTranslations("builder.editor");
  if (state.kind === "error") {
    return (
      <span role="alert" className="text-13 wrap-anywhere text-status-danger">
        {state.message}
      </span>
    );
  }
  const label =
    state.kind === "saving"
      ? t("save.saving")
      : state.kind === "saved"
        ? t("save.saved")
        : state.kind === "dirty"
          ? t("save.dirty")
          : idle;
  if (!label) return null;
  return (
    <span role="status">
      <Hint>{label}</Hint>
    </span>
  );
}

export function Disclosure({
  label,
  aside,
  open,
  defaultOpen = false,
  onOpenChange,
  children,
}: {
  label: ReactNode;
  aside?: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}) {
  const [inner, setInner] = useState(defaultOpen);
  const id = useId();
  const expanded = open ?? inner;
  const toggle = () => {
    setInner(!expanded);
    onOpenChange?.(!expanded);
  };
  return (
    <div className="flex min-w-0 flex-col gap-10">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-8">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={toggle}
          className="flex cursor-pointer items-center gap-8 border-0 bg-transparent p-0 text-left text-13 font-medium text-meta hover:text-ink"
        >
          <Icon
            name={expanded ? "chevron-down" : "chevron-right"}
            size={12}
            className="text-dim"
          />
          {label}
        </button>
        {aside}
      </div>
      <div id={id} hidden={!expanded} className="min-w-0">
        {expanded ? children : null}
      </div>
    </div>
  );
}

function chipLabel(item: unknown): string {
  if (typeof item === "string") return item;
  if (typeof item === "number" || typeof item === "boolean") {
    return String(item);
  }
  if (item === null || item === undefined) return "";
  const record = item as Record<string, unknown>;
  for (const key of ["host", "url", "name", "id"]) {
    const value = record[key];
    if (typeof value === "string" && value.length > 0) return value;
  }
  return JSON.stringify(item);
}

/** Add with Enter, remove with the x. Entries that are no strings are marked. */
export function ListField({
  label,
  items,
  placeholder,
  mono,
  disabled,
  onAdd,
  onRemove,
}: {
  label: ReactNode;
  items: readonly unknown[];
  placeholder?: string;
  mono?: boolean;
  disabled?: boolean;
  onAdd: (value: string) => void;
  onRemove: (index: number) => void;
}) {
  const t = useTranslations("builder.editor");
  const [value, setValue] = useState("");
  const id = useId();
  const submit = () => {
    const next = value.trim();
    if (!next) return;
    onAdd(next);
    setValue("");
  };
  return (
    <Stack gap={6}>
      <label htmlFor={id} className="text-13 font-medium text-meta">
        {label}
      </label>
      {items.length > 0 && (
        <ul className="m-0 flex list-none flex-wrap gap-6 p-0">
          {items.map((item, index) => {
            const text = chipLabel(item);
            const malformed = typeof item !== "string";
            return (
              <li
                key={`${text}-${index}`}
                title={malformed ? t("list.malformed") : undefined}
                className={cn(
                  "inline-flex h-26 max-w-full items-center gap-4 rounded-menu border bg-surface pr-2 pl-8 text-13 text-ink",
                  malformed ? "border-status-warning" : "border-line",
                  mono && "font-mono",
                )}
              >
                <span className="min-w-0 truncate">{text}</span>
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={t("list.remove", { value: text })}
                  onClick={() => onRemove(index)}
                  className="inline-flex h-22 w-22 shrink-0 cursor-pointer items-center justify-center rounded-keycap border-0 bg-transparent text-meta hover:text-ink disabled:cursor-default"
                >
                  <Icon name="x" size={12} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex min-w-0 items-center gap-8">
        <TextInput
          id={id}
          mono={mono}
          value={value}
          disabled={disabled}
          placeholder={placeholder}
          className="min-w-0 flex-1"
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              submit();
            }
          }}
        />
        <Button
          size={32}
          disabled={disabled || value.trim().length === 0}
          onClick={submit}
        >
          {t("list.add")}
        </Button>
      </div>
    </Stack>
  );
}

/** Reorder by dragging, or with Alt and the arrow keys. */
export function useSortableRows(
  count: number,
  onMove: (from: number, to: number) => void,
  disabled = false,
) {
  const [dragging, setDragging] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);

  const rowProps = (index: number) =>
    disabled
      ? {}
      : {
          draggable: true,
          onDragStart: (event: DragEvent<HTMLElement>) => {
            event.dataTransfer.effectAllowed = "move";
            setDragging(index);
          },
          onDragOver: (event: DragEvent<HTMLElement>) => {
            event.preventDefault();
            setOver(index);
          },
          onDrop: (event: DragEvent<HTMLElement>) => {
            event.preventDefault();
            if (dragging !== null && dragging !== index) {
              onMove(dragging, index);
            }
            setDragging(null);
            setOver(null);
          },
          onDragEnd: () => {
            setDragging(null);
            setOver(null);
          },
          onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
            if (!event.altKey) return;
            const to =
              event.key === "ArrowUp"
                ? index - 1
                : event.key === "ArrowDown"
                  ? index + 1
                  : -1;
            if (to < 0 || to >= count) return;
            event.preventDefault();
            onMove(index, to);
          },
        };

  return { rowProps, dragging, over };
}

/** A debounced commit that can also run right now. */
export function useDebouncedCommit(delayMs: number) {
  const timer = useRef<number | null>(null);
  const pending = useRef<(() => void) | null>(null);

  const flush = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    const run = pending.current;
    pending.current = null;
    run?.();
  }, []);

  const schedule = useCallback(
    (run: () => void) => {
      if (timer.current !== null) window.clearTimeout(timer.current);
      pending.current = run;
      timer.current = window.setTimeout(flush, delayMs);
    },
    [delayMs, flush],
  );

  useEffect(() => flush, [flush]);

  return { schedule, flush };
}

/** Message keys are snake_case; manifest ids and core keys are not. */
export function snakeKey(value: string): string {
  return value
    .replace(/-/g, "_")
    .replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

/** Cmd or Ctrl + S. */
export function isSaveShortcut(event: KeyboardEvent<HTMLElement>): boolean {
  return (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s";
}
