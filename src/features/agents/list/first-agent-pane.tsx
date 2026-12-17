"use client";

import { useTranslations } from "next-intl";

import { Button, ErrorBlock, Pane } from "@/components/ui";
import {
  type FirstRunOnboardingDto,
  getFirstRunOnboarding,
} from "@/lib/core/agents";
import { ApiError } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

/** The runtime is down (503): the page says so already. */
async function loadOnboarding(): Promise<FirstRunOnboardingDto | null> {
  return getFirstRunOnboarding().catch((cause: unknown) => {
    if (cause instanceof ApiError && cause.status === 503) return null;
    throw cause;
  });
}

/**
 * #2054: a fresh installation has no agent of the operator's making. Points to
 * the creation flow; gone once the middleware says it is no longer due.
 */
export function FirstAgentPane() {
  const t = useTranslations("agents_index");
  const offer = useResource(() => loadOnboarding());

  if (offer.error !== undefined && !offer.data) {
    return (
      <ErrorBlock
        title={t("first_run.load_error")}
        error={offer.error}
        onRetry={() => void offer.reload()}
      />
    );
  }
  if (!offer.data?.required) return null;

  return (
    <Pane title={t("first_run.title")}>
      <span className="text-14 leading-[1.5] text-text">
        {t("first_run.body")}
      </span>
      <div>
        <Button variant="primary" href="/agents/new" iconRight="arrow-right">
          {t("first_run.submit")}
        </Button>
      </div>
    </Pane>
  );
}
