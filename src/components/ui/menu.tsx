"use client";

import { useRouter } from "next/navigation";
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useRef,
  useState,
} from "react";

import { cn } from "@/lib/cn";

import { Icon, type IconName } from "./icon";
import { IconButton } from "./icon-button";
import { useAnchoredPopover } from "./use-anchored-popover";

export type MenuItem = {
  label: ReactNode;
  icon?: IconName;
  onSelect?: () => void;
  href?: string;
  /** Destructive entry: red text, never a red surface. */
  danger?: boolean;
  disabled?: boolean;
};

export type MenuProps = {
  items: readonly MenuItem[];
  /** Accessible name of the `dots` button. */
  label: string;
  /** Replaces the icon of the trigger. */
  icon?: IconName;
};

/** Row actions behind a `dots` button. */
export function Menu({ items, label, icon = "dots" }: MenuProps) {
  const router = useRouter();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  }, []);

  const dismiss = useCallback(() => close(false), [close]);
  useAnchoredPopover(open, triggerRef, popoverRef, dismiss);

  const firstEnabled = () => items.findIndex((item) => !item.disabled);

  const move = (from: number, step: 1 | -1) => {
    let next = from;
    for (let i = 0; i < items.length; i += 1) {
      next = (next + step + items.length) % items.length;
      if (!items[next]?.disabled) break;
    }
    setActive(next);
  };

  const select = (item: MenuItem | undefined) => {
    if (!item || item.disabled) return;
    close();
    item.onSelect?.();
    if (item.href) router.push(item.href);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!open) {
      if (["ArrowDown", "Enter", " "].includes(event.key)) {
        event.preventDefault();
        setActive(firstEnabled());
        setOpen(true);
      }
      return;
    }
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        move(active, 1);
        break;
      case "ArrowUp":
        event.preventDefault();
        move(active < 0 ? 0 : active, -1);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        select(items[active]);
        break;
      case "Escape":
        event.preventDefault();
        event.stopPropagation();
        close();
        break;
      case "Tab":
        close(false);
        break;
    }
  };

  return (
    <>
      <IconButton
        ref={triggerRef}
        icon={icon}
        label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setActive(-1);
          if (open) close();
          else setOpen(true);
        }}
        onKeyDown={onKeyDown}
      />
      <div
        ref={popoverRef}
        popover="manual"
        role="menu"
        aria-label={label}
        className="fixed inset-auto m-0 overflow-hidden rounded-control border border-line-strong bg-surface p-4 text-ink shadow-lit"
      >
        {items.map((item, index) => (
          <div
            key={index}
            role="menuitem"
            aria-disabled={item.disabled || undefined}
            onPointerEnter={() => !item.disabled && setActive(index)}
            onClick={() => select(item)}
            className={cn(
              "flex h-32 items-center gap-10 rounded-small px-10 text-14 whitespace-nowrap",
              item.danger ? "text-status-danger" : "text-text",
              item.disabled ? "cursor-default opacity-[.5]" : "cursor-pointer",
              index === active && "bg-lit",
            )}
          >
            {item.icon && <Icon name={item.icon} size={14} />}
            {item.label}
          </div>
        ))}
      </div>
    </>
  );
}
