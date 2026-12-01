import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { RequestFailedView } from "@/components/shell/request-failed-view";
import { sanitiseFailureCode } from "@/lib/navigation-failure";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("error");
  return { title: t("request.meta_title") };
}

type SearchParams = Record<string, string | string[] | undefined>;

function statusOf(value: unknown): number | null {
  if (typeof value !== "string" || !/^[1-5]\d\d$/.test(value)) return null;
  return Number(value);
}

export default async function RequestFailedPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  return (
    <RequestFailedView
      status={statusOf(params["status"])}
      code={sanitiseFailureCode(params["code"])}
    />
  );
}
