"use client";

import { useTranslations } from "next-intl";

import { Page, PageHeader } from "@/components/ui";

import { EndpointsSection } from "./webhook-endpoints";
import { WebhookPosture } from "./webhook-posture";
import { SubscriptionsSection } from "./webhook-subscriptions";

/** Inbound endpoints start runs; outbound subscriptions receive run events. */
export function WebhooksScreen() {
  const t = useTranslations("webhooks");
  return (
    <Page>
      <PageHeader
        title={t("title")}
        breadcrumbs={[
          { label: t("breadcrumb.flows") },
          { label: t("title"), href: "/flows/webhooks" },
        ]}
        description={t("description")}
      />
      <WebhookPosture />
      <EndpointsSection />
      <SubscriptionsSection />
    </Page>
  );
}
