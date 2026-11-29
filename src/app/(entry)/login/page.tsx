import type { Metadata } from "next";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";

import { LoginScreen } from "@/features/entry/login-screen";
import { sanitiseReturnPath } from "@/lib/core/return-path";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("login");
  return { title: t("title") };
}

type SearchParams = Record<string, string | string[] | undefined>;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const host = (await headers()).get("host");
  return (
    <LoginScreen
      returnPath={sanitiseReturnPath(params["return"])}
      forceForm={params["reauth"] === "1"}
      setupDone={params["setup"] === "done"}
      instance={process.env["IDARIA_UI_INSTANCE_NAME"]?.trim() || host}
    />
  );
}
