import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import {
  parseKind,
  parseQuery,
  parseSource,
} from "@/features/plugins/catalog-params";
import { CatalogScreen } from "@/features/plugins/catalog-screen";

type Param = string | string[] | undefined;

function single(value: Param): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("plugins");
  return { title: t("title.list") };
}

export default async function PluginsPage({
  searchParams,
}: {
  searchParams: Promise<
    Record<
      "source" | "kind" | "q" | "highlight" | "connected" | "reason",
      Param
    >
  >;
}) {
  const params = await searchParams;
  return (
    <CatalogScreen
      source={parseSource(single(params.source))}
      kind={parseKind(single(params.kind))}
      query={parseQuery(single(params.q))}
      highlight={single(params.highlight)}
      connected={single(params.connected)}
      reason={single(params.reason)}
    />
  );
}
