"use client";

import { useTranslations } from "next-intl";

import { Button, Cone, Hint } from "@/components/ui";
import type { RuntimeReadinessCause } from "@/lib/core/runtime-readiness";

/** Empty room of a fresh install: no error, a way to the LLM access. */
export function OrchestratorSetupState({
  cause,
}: {
  cause: RuntimeReadinessCause;
}) {
  const t = useTranslations("orchestrators");
  const variant =
    cause === "no_assignment"
      ? "no_assignment"
      : cause === "unknown"
        ? "unknown"
        : "no_access";

  return (
    <section className="glass relative flex min-h-420 flex-col justify-center overflow-hidden rounded-panel border border-line p-40">
      <Cone variant="panel" />
      <div className="relative flex max-w-[72ch] flex-col gap-12">
        <Hint>{t("setup.eyebrow")}</Hint>
        <h2 className="m-0 text-22 font-light text-ink">
          {t(`setup.title_${variant}`)}
        </h2>
        <p className="m-0 text-15 leading-[1.5] text-text">
          {t(`setup.body_${variant}`)}
        </p>
        <div>
          <Button variant="primary" href="/system/llm" iconRight="arrow-right">
            {t(
              cause === "no_assignment"
                ? "setup.cta_no_assignment"
                : "setup.cta",
            )}
          </Button>
        </div>
      </div>
    </section>
  );
}
