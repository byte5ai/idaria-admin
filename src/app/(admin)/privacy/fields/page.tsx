import { FieldsScreen } from "@/features/privacy/fields/fields-screen";
import { LegacyView } from "@/features/privacy/fields/legacy-view";
import {
  FIELD_CLASSIFICATION_STATUSES,
  type FieldClassificationStatus,
} from "@/lib/core/api";

type Search = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function parseStatus(raw: string | undefined): FieldClassificationStatus {
  return (FIELD_CLASSIFICATION_STATUSES as readonly string[]).includes(
    raw ?? "",
  )
    ? (raw as FieldClassificationStatus)
    : "suggested";
}

export default async function PrivacyFieldsPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const params = await searchParams;
  if (first(params["view"]) === "legacy") return <LegacyView />;
  return (
    <FieldsScreen
      status={parseStatus(first(params["status"]))}
      tool={first(params["tool"])?.trim() || null}
      field={first(params["field"])?.trim() || null}
    />
  );
}
