"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { cn } from "@/lib/cn";

import { AREAS, OTHER_AREA } from "./create-logic";

/** What the agent helps with first. Native radios: arrow keys work. */
export function StepArea({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (area: string) => void;
}) {
  const t = useTranslations("agent_create");
  const name = useId();
  return (
    <div
      role="radiogroup"
      aria-label={t("area.title")}
      className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-12 max-[820px]:grid-cols-1"
    >
      {AREAS.map((area) => {
        const selected = area === value;
        return (
          <label
            key={area}
            className={cn(
              "flex cursor-pointer flex-col gap-10 rounded-panel border p-20 transition-colors duration-150 ease-light hover:border-ink has-focus-visible:ring-focus",
              selected
                ? "glass-lit border-ink shadow-lit"
                : "glass border-line hover:border-line-strong",
            )}
          >
            <input
              type="radio"
              name={name}
              value={area}
              checked={selected}
              onChange={() => onChange(area)}
              className="sr-only"
            />
            <span className="text-17 font-medium text-ink">
              {t(`area.${area}_name`)}
            </span>
            <span className="text-14 leading-[1.5] text-text">
              {t(`area.${area}_description`)}
            </span>
            {area !== OTHER_AREA && (
              <span className="flex flex-col gap-2">
                <span className="text-13 text-meta">{t("area.ask")}</span>
                <span className="text-14 text-ink">
                  {t(`area.${area}_question`)}
                </span>
              </span>
            )}
          </label>
        );
      })}
    </div>
  );
}
