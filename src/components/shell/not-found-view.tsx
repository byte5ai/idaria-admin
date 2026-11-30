import { useTranslations } from "next-intl";

import { Button, Cone } from "@/components/ui";
import { cn } from "@/lib/cn";

/** What was not found; the generic text fits any route. */
export type NotFoundSubject = "page" | "orchestrator" | "draft";

/** 404 in the empty room. `standalone` fills the page without a shell. */
export function NotFoundView({
  standalone,
  subject = "page",
}: {
  standalone?: boolean;
  subject?: NotFoundSubject;
}) {
  const t = useTranslations("error");
  return (
    <div
      className={cn(
        "relative overflow-hidden bg-ground",
        standalone
          ? "min-h-dvh p-48"
          : "min-h-560 rounded-panel border border-line p-48",
      )}
    >
      <Cone variant="panel" />
      <div className="relative mt-140 flex max-w-360 flex-col gap-14">
        <span className="font-mono text-13 text-meta">404</span>
        <h1 className="m-0 text-36 leading-[1.2] font-light tracking-[-0.5px] text-ink">
          {t("not_found.title")}
        </h1>
        <p className="m-0 text-15 leading-[1.5] text-text">
          {t(`not_found.body_${subject}`)}
        </p>
        <div>
          <Button href="/" iconRight="arrow-right">
            {t("button.to_overview")}
          </Button>
        </div>
      </div>
    </div>
  );
}
