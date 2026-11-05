import { EvidenceScreen } from "@/features/privacy/evidence/evidence-screen";

export default async function PrivacyEvidencePage({
  searchParams,
}: {
  searchParams: Promise<{ turn?: string | string[] }>;
}) {
  const { turn } = await searchParams;
  const value = (Array.isArray(turn) ? turn[0] : turn)?.trim() ?? "";
  return (
    <EvidenceScreen
      turnId={value.length > 0 && value.length <= 512 ? value : null}
    />
  );
}
