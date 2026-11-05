"use client";

import { type RefObject, useEffect, useLayoutEffect } from "react";

const GAP = 4;
const EDGE = 8;

function place(anchor: HTMLElement, popover: HTMLElement) {
  const rect = anchor.getBoundingClientRect();
  const height = popover.offsetHeight;
  const below = rect.bottom + GAP + height <= window.innerHeight - EDGE;
  popover.style.minWidth = `${rect.width}px`;
  // Opens to the right unless the window ends there: then it grows to the left.
  const width = popover.offsetWidth;
  const right = document.documentElement.clientWidth - EDGE;
  const fits = rect.left + width <= right;
  const left = fits ? rect.left : Math.max(EDGE, rect.right - width);
  popover.style.left = `${left}px`;
  popover.style.top = below
    ? `${rect.bottom + GAP}px`
    : `${Math.max(EDGE, rect.top - GAP - height)}px`;
}

/**
 * Shows a `popover="manual"` element next to its anchor. Panes clip with
 * `overflow-hidden` and modals live in the top layer, so a menu has to live
 * there too.
 */
export function useAnchoredPopover(
  open: boolean,
  anchorRef: RefObject<HTMLElement | null>,
  popoverRef: RefObject<HTMLElement | null>,
  onDismiss: () => void,
) {
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const popover = popoverRef.current;
    if (!open || !anchor || !popover) return undefined;

    popover.showPopover();
    place(anchor, popover);

    const reposition = () => place(anchor, popover);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
      if (popover.isConnected && popover.matches(":popover-open")) {
        popover.hidePopover();
      }
    };
  }, [open, anchorRef, popoverRef]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        anchorRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      onDismiss();
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open, anchorRef, popoverRef, onDismiss]);
}
