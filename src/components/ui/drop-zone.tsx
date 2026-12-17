"use client";

import { type ReactNode, useId, useState } from "react";

import { cn } from "@/lib/cn";

import { Icon } from "./icon";

export type DropZoneProps = {
  /** „service-account.json ablegen“. */
  label: ReactNode;
  /** „oder Datei wählen · wird in 3 Felder zerlegt“. */
  hint?: ReactNode;
  /** File types, as in the `accept` attribute. */
  accept?: string;
  disabled?: boolean;
  onFile: (file: File) => void;
};

/** Drop area for one file. Click and keyboard open the file dialog. */
export function DropZone({
  label,
  hint,
  accept,
  disabled,
  onFile,
}: DropZoneProps) {
  const id = useId();
  const [over, setOver] = useState(false);

  return (
    <label
      htmlFor={id}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        const file = event.dataTransfer.files[0];
        if (file && !disabled) onFile(file);
      }}
      className={cn(
        "relative flex flex-col items-center gap-8 rounded-control border border-dashed p-22 transition-colors duration-150 ease-light focus-within:border-ink focus-within:ring-focus",
        over ? "border-ink bg-surface" : "border-line-strong",
        disabled
          ? "cursor-default opacity-[.5]"
          : "cursor-pointer hover:border-ink",
      )}
    >
      <input
        id={id}
        type="file"
        accept={accept}
        disabled={disabled}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onFile(file);
          event.target.value = "";
        }}
      />
      <Icon name="upload" size={18} className="text-meta" />
      <span className="text-14 text-ink">{label}</span>
      {hint && <span className="text-12 text-meta">{hint}</span>}
    </label>
  );
}
