import { Fragment, type ReactNode } from "react";

import { Stack } from "./layout";
import { Status } from "./status";

export type ReceiptReason = { count: number; code: string };

export type ResultReceiptProps = {
  /** Small heading, for example „3 · Quittung“. */
  label?: ReactNode;
  /** Headline count: „34 übernommen“. */
  applied: ReactNode;
  /** „4 übersprungen“. */
  skipped?: ReactNode;
  /** „2 fehlgeschlagen“. */
  failed?: ReactNode;
  /** Reasons behind skips as `2 × detector_hit · 1 × stale`. */
  reasons?: readonly ReceiptReason[];
  /** „weitere möglich, erneut ausführen“ and the like. */
  note?: ReactNode;
  /** Undo link for the last bulk action. */
  action?: ReactNode;
};

/** Preview, run, then this receipt with counts and reasons. */
export function ResultReceipt({
  label,
  applied,
  skipped,
  failed,
  reasons,
  note,
  action,
}: ResultReceiptProps) {
  return (
    <Stack>
      {label && (
        <span className="text-13 leading-[1.45] text-meta">{label}</span>
      )}
      <Status tone="ok" size={15}>
        {applied}
      </Status>
      {skipped && <Status tone="neutral">{skipped}</Status>}
      {failed && <Status tone="down">{failed}</Status>}
      {reasons && reasons.length > 0 && (
        <span className="text-13 leading-[1.45] text-meta">
          {reasons.map((reason, index) => (
            <Fragment key={reason.code}>
              {index > 0 && " · "}
              {reason.count} × <code className="font-mono">{reason.code}</code>
            </Fragment>
          ))}
        </span>
      )}
      {note && <span className="text-13 leading-[1.45] text-meta">{note}</span>}
      {action}
    </Stack>
  );
}
