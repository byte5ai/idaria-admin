"use client";

import { type ReactNode, useState } from "react";

import { Icon } from "@/components/ui";

/** Text toggle for what stays on demand: details, traces, step lists. */
export function Disclosure({
  label,
  defaultOpen = false,
  children,
}: {
  label: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="flex min-w-0 flex-col gap-8">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="inline-flex cursor-pointer items-center gap-6 self-start border-0 bg-transparent p-0 text-left text-13 text-meta hover:text-ink"
      >
        <Icon name={open ? "chevron-down" : "chevron-right"} size={11} />
        {label}
      </button>
      {open && children}
    </div>
  );
}
