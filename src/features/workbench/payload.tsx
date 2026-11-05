"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Pre, TextLink } from "@/components/ui";

const LIMIT = 4000;

function toText(value: unknown): string {
  if (typeof value === "string") return value;
  return JSON.stringify(value ?? {}, null, 2) ?? "";
}

/** Tool input or output on demand. Long texts stay short until asked for. */
export function Payload({ label, value }: { label: string; value: unknown }) {
  const t = useTranslations("workbench");
  const [full, setFull] = useState(false);
  const text = toText(value);
  const cut = !full && text.length > LIMIT;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <span className="text-12 text-meta">{label}</span>
      <Pre className="max-h-280 overflow-y-auto wrap-anywhere whitespace-pre-wrap">
        {cut ? `${text.slice(0, LIMIT)}…` : text}
      </Pre>
      {cut && (
        <TextLink className="self-start" onClick={() => setFull(true)}>
          {t("trace.show_all", { count: text.length })}
        </TextLink>
      )}
    </div>
  );
}
