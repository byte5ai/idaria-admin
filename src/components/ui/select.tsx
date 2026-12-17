"use client";

import { useTranslations } from "next-intl";
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import { cn } from "@/lib/cn";

import { Code } from "./code";
import { useFieldControl } from "./field";
import { Icon } from "./icon";
import { useAnchoredPopover } from "./use-anchored-popover";

export type SelectOption<V extends string = string> = {
  value: V;
  label: ReactNode;
  /** Plain text for type-ahead and search when `label` is not a string. */
  text?: string;
  /** Shows the label as mono code: models, paths, identifiers. */
  mono?: boolean;
  description?: ReactNode;
  disabled?: boolean;
};

export type SelectProps<V extends string = string> = {
  value?: V;
  onChange?: (value: V) => void;
  options: readonly SelectOption<V>[];
  placeholder?: string;
  /** Adds a search box with hit count and „nichts gefunden“. */
  searchable?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  id?: string;
  /** Needed when the select has no `Field` label. */
  "aria-label"?: string;
  /** Goes on the trigger, for example a width like `w-180`. */
  className?: string;
};

function optionText(option: SelectOption<string>): string {
  if (option.text) return option.text;
  return typeof option.label === "string" ? option.label : option.value;
}

export function Select<V extends string = string>({
  value,
  onChange,
  options,
  placeholder,
  searchable,
  disabled,
  invalid,
  id,
  "aria-label": ariaLabel,
  className,
}: SelectProps<V>) {
  const t = useTranslations("global");
  const control = useFieldControl({ id, invalid });
  const listId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const typeahead = useRef({ text: "", at: 0 });

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [query, setQuery] = useState("");

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return options;
    return options.filter((option) =>
      optionText(option).toLowerCase().includes(needle),
    );
  }, [options, query]);

  const selected = options.find((option) => option.value === value);

  const close = useCallback((refocus = true) => {
    setOpen(false);
    setQuery("");
    if (refocus) triggerRef.current?.focus();
  }, []);

  const dismiss = useCallback(() => close(false), [close]);
  useAnchoredPopover(open, triggerRef, popoverRef, dismiss);

  const openList = () => {
    if (disabled) return;
    setActive(options.findIndex((option) => option.value === value));
    setOpen(true);
    if (searchable) requestAnimationFrame(() => searchRef.current?.focus());
  };

  const choose = (option: SelectOption<V> | undefined) => {
    if (!option || option.disabled) return;
    onChange?.(option.value);
    close();
  };

  const move = (from: number, step: 1 | -1) => {
    let next = from;
    for (let i = 0; i < visible.length; i += 1) {
      next = (next + step + visible.length) % visible.length;
      if (!visible[next]?.disabled) break;
    }
    setActive(next);
  };

  const jumpTo = (char: string) => {
    const now = Date.now();
    const state = typeahead.current;
    state.text = now - state.at > 600 ? char : state.text + char;
    state.at = now;
    const hit = visible.findIndex(
      (option) =>
        !option.disabled &&
        optionText(option).toLowerCase().startsWith(state.text),
    );
    if (hit >= 0) setActive(hit);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
        event.preventDefault();
        openList();
      }
      return;
    }
    const inSearch = event.target === searchRef.current;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        move(active, 1);
        return;
      case "ArrowUp":
        event.preventDefault();
        move(active < 0 ? 0 : active, -1);
        return;
      case "Home":
      case "End":
        if (inSearch) return;
        event.preventDefault();
        if (event.key === "Home") move(-1, 1);
        else move(visible.length, -1);
        return;
      case "Enter":
        event.preventDefault();
        choose(visible[active]);
        return;
      case "Escape":
        // Keeps a surrounding modal open.
        event.preventDefault();
        event.stopPropagation();
        close();
        return;
      case "Tab":
        close(false);
        return;
      default:
        if (inSearch) return;
        if (event.key === " ") {
          event.preventDefault();
          choose(visible[active]);
        } else if (event.key.length === 1) {
          jumpTo(event.key.toLowerCase());
        }
    }
  };

  const activeId = active >= 0 ? `${listId}-${active}` : undefined;

  return (
    <>
      <button
        ref={triggerRef}
        id={control.id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && !searchable ? activeId : undefined}
        aria-label={ariaLabel}
        aria-invalid={control.invalid || undefined}
        aria-describedby={control.describedBy}
        disabled={disabled}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onKeyDown}
        className={cn(
          "flex h-42 cursor-pointer items-center gap-8 rounded-control border bg-lit px-12 py-0 text-left text-14 text-ink transition-colors duration-150 ease-light not-disabled:hover:border-ink disabled:cursor-default disabled:opacity-[.5]",
          open
            ? "border-ink ring-focus"
            : control.invalid
              ? "border-status-danger"
              : "border-line-strong",
          className,
        )}
      >
        <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap">
          {selected ? (
            <OptionLabel option={selected} />
          ) : (
            <span className="text-meta">
              {placeholder ?? t("select.placeholder")}
            </span>
          )}
        </span>
        <Icon name="chevron-down" size={14} className="text-meta" />
      </button>

      <div
        ref={popoverRef}
        popover="manual"
        className="fixed inset-auto m-0 max-h-320 max-w-[calc(100vw-16px)] overflow-y-auto rounded-control border border-line-strong bg-surface p-4 text-ink shadow-lit"
      >
        {searchable && (
          <div className="flex items-center gap-8 border-b border-b-line px-8 pb-6">
            <Icon name="search" size={14} className="text-meta" />
            <input
              ref={searchRef}
              type="search"
              value={query}
              aria-label={t("select.search")}
              aria-controls={listId}
              aria-activedescendant={activeId}
              placeholder={t("select.search")}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              className="h-30 min-w-0 flex-1 border-0 bg-transparent text-14 text-ink outline-none"
            />
            <span className="text-12 text-meta tabular-nums">
              {t("select.match_count", { count: visible.length })}
            </span>
          </div>
        )}
        <div id={listId} role="listbox" aria-label={ariaLabel}>
          {visible.map((option, index) => (
            <div
              key={option.value}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={option.value === value}
              aria-disabled={option.disabled || undefined}
              onPointerEnter={() => !option.disabled && setActive(index)}
              onClick={() => choose(option)}
              className={cn(
                "flex min-h-34 items-center gap-8 rounded-small px-8 py-6 text-14",
                option.disabled
                  ? "cursor-default opacity-[.5]"
                  : "cursor-pointer",
                index === active && "bg-lit",
              )}
            >
              <span className="flex min-w-0 flex-1 flex-col gap-2">
                <span className="overflow-hidden text-ellipsis whitespace-nowrap">
                  <OptionLabel option={option} />
                </span>
                {option.description && (
                  <span className="text-12 text-meta">
                    {option.description}
                  </span>
                )}
              </span>
              {option.value === value && (
                <Icon name="check" size={14} className="text-ink" />
              )}
            </div>
          ))}
          {visible.length === 0 && (
            <p className="m-0 px-8 py-8 text-13 text-meta">
              {t(query ? "select.no_match" : "select.no_option")}
            </p>
          )}
        </div>
      </div>
    </>
  );
}

function OptionLabel({ option }: { option: SelectOption<string> }) {
  return option.mono ? <Code>{option.label}</Code> : option.label;
}
