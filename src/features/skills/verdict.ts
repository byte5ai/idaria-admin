import {
  SCAN_VERDICTS,
  type ScanVerdictValue,
  type SignTone,
} from "@/components/ui";

/** Anything the UI cannot read counts as unscanned, so it fails closed. */
export function toVerdict(
  severity: string | null | undefined,
): ScanVerdictValue {
  return (SCAN_VERDICTS as readonly string[]).includes(severity ?? "")
    ? (severity as ScanVerdictValue)
    : "not_yet_scanned";
}

export function verdictSign(verdict: ScanVerdictValue): SignTone | undefined {
  if (verdict === "high_risk" || verdict === "scan_failed") return "down";
  if (verdict === "flagged" || verdict === "too_large_to_scan") return "warn";
  return undefined;
}

/** Skills acknowledge findings only, per the catalog. */
export function canAcknowledgeSkill(verdict: ScanVerdictValue): boolean {
  return verdict === "flagged" || verdict === "high_risk";
}
