"use client";

import { useTranslations } from "next-intl";

import { Button, Code, StatusSign } from "@/components/ui";

type Kind = "denied" | "missing" | "server" | "other";

function kindOf(status: number | null): Kind {
  if (status === 401 || status === 403) return "denied";
  if (status === 404 || status === 410) return "missing";
  if (status !== null && status >= 500) return "server";
  return "other";
}

/**
 * A link or redirect into `/bot-api` answered with an error. The proxy sends
 * the browser here instead of showing the middleware's raw answer
 * (`lib/navigation-failure.ts`).
 */
export function RequestFailedView({
  status,
  code,
}: {
  status: number | null;
  code: string | null;
}) {
  const t = useTranslations("error");
  const reference = code ?? (status === null ? null : `http_${String(status)}`);
  return (
    <div className="flex min-h-560 flex-col gap-14 rounded-panel border border-line bg-ground p-48">
      <div className="mt-140 flex max-w-420 flex-col gap-14">
        <span className="inline-flex items-center gap-7 text-14 font-medium whitespace-nowrap text-status-danger">
          <StatusSign tone="down" />
          {t("request.status")}
        </span>
        <h1 className="m-0 text-32 leading-[1.2] font-light tracking-[-0.5px] text-ink">
          {t(`request.title_${kindOf(status)}`)}
        </h1>
        <p className="m-0 text-15 leading-[1.5] text-text">
          {t("request.body")}
        </p>
        <div className="flex flex-wrap gap-8">
          <Button
            variant="primary"
            icon="chevron-left"
            onClick={() => window.history.back()}
          >
            {t("button.back")}
          </Button>
          <Button variant="ghost" href="/">
            {t("button.to_overview")}
          </Button>
        </div>
        {reference && (
          <span className="text-13 text-meta">
            {t("request.reference")} <Code>{reference}</Code>
          </span>
        )}
      </div>
    </div>
  );
}
