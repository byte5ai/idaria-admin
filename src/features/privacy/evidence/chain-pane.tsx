"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  DegradedSection,
  ErrorBlock,
  Hint,
  Pane,
  Row,
  Stack,
  Status,
} from "@/components/ui";
import {
  getProvenancePublicKey,
  type ProvenanceVerifyDto,
  verifyProvenance,
} from "@/lib/core/provenance";
import { useResource } from "@/lib/use-resource";

type Translate = ReturnType<typeof useTranslations>;

function findingsOf(result: ProvenanceVerifyDto, t: Translate): string[] {
  const lines: string[] = [];
  if (result.breakKind) {
    lines.push(
      t("chain.break", {
        kind: result.breakKind,
        seq: result.firstBrokenSeq ?? 0,
      }),
    );
  }
  for (const finding of result.checkpoints.findings) {
    lines.push(t("chain.checkpoint_finding", finding));
  }
  for (const finding of result.anchor?.findings ?? []) {
    lines.push(t("chain.anchor_finding", finding));
  }
  if (!result.prefix.anchored && !result.prefix.unanchoredReason) {
    lines.push(t("chain.unanchored"));
  }
  const premature = result.prefix.prematureDeletion;
  if (premature) {
    lines.push(
      t("chain.premature", {
        after: premature.provenCreatedAfterIso,
        days: premature.retentionDays,
      }),
    );
  }
  return lines;
}

/** Information that never turns the verdict red on its own. */
function notesOf(result: ProvenanceVerifyDto, t: Translate): string[] {
  const notes: string[] = [];
  const { prefix, checkpoints, anchor } = result;
  if (
    prefix.unanchoredReason === "no_signing_key" &&
    prefix.reapedUpToSeq > 0
  ) {
    notes.push(t("chain.note_prefix", { seq: prefix.reapedUpToSeq }));
  }
  if (checkpoints.awaitingFirstCheckpoint) {
    notes.push(t("chain.note_awaiting"));
  }
  if (checkpoints.unchecked > 0) {
    notes.push(t("chain.note_unchecked", { count: checkpoints.unchecked }));
  }
  if (anchor?.configured && anchor.status === "missing") {
    notes.push(t("chain.note_anchor_missing"));
  }
  if (anchor?.configured && anchor.status === "unreadable") {
    notes.push(t("chain.note_anchor_unreadable"));
  }
  if (anchor?.configured && anchor.malformedLines > 0) {
    notes.push(
      t("chain.note_anchor_malformed", { count: anchor.malformedLines }),
    );
  }
  if (result.preChainRows > 0) {
    notes.push(t("chain.note_pre_chain", { count: result.preChainRows }));
  }
  return notes;
}

/** Belongs to the line about the key, not to the informative notes. */
function anchorMatch(result: ProvenanceVerifyDto | null, t: Translate) {
  const anchor = result?.anchor;
  return anchor?.configured && anchor.status === "ok"
    ? ` · ${t("chain.note_anchor_match", {
        matched: anchor.matched,
        records: anchor.records,
      })}`
    : "";
}

/** A middleware without `verdict` could never vouch for a signature. */
export function verdictOf(
  result: ProvenanceVerifyDto,
): ProvenanceVerifyDto["verdict"] {
  return result.verdict ?? (result.ok ? "unsigned" : "broken");
}

function Verdict({ result }: { result: ProvenanceVerifyDto | null }) {
  const t = useTranslations("privacy_evidence");
  if (!result) {
    return (
      <Row>
        <Status tone="rest" size={15}>
          {t("chain.not_checked")}
        </Status>
        <Hint>{t("chain.not_checked_detail")}</Hint>
      </Row>
    );
  }
  const verdict = verdictOf(result);
  const count = result.checkedEntries;
  const head = result.headSeq ?? result.recordedHeadSeq;
  const tone =
    verdict === "verified" ? "ok" : verdict === "unsigned" ? "warn" : "down";
  return (
    <Row>
      <Status tone={tone} size={15}>
        {t(`chain.${verdict}`)}
      </Status>
      <Hint>{t(`chain.${verdict}_detail`, { count, head })}</Hint>
    </Row>
  );
}

/** The one real check. The header's situation line reads it as well. */
export function useChainCheck() {
  const [result, setResult] = useState<ProvenanceVerifyDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(undefined);

  const verify = async () => {
    setBusy(true);
    setError(undefined);
    await verifyProvenance()
      .then((verified) => {
        setResult(verified);
        return verified;
      })
      .catch((cause: unknown) => setError(cause));
    setBusy(false);
  };

  return { result, busy, error, verify };
}

export function ChainPane({
  check,
}: {
  check: ReturnType<typeof useChainCheck>;
}) {
  const t = useTranslations("privacy_evidence");
  const posture = useResource(getProvenancePublicKey);
  const { result, busy, error } = check;

  const verify = async () => {
    await Promise.all([check.verify(), posture.reload()]);
  };

  const key = posture.data;
  const findings = result ? findingsOf(result, t) : [];
  const notes = result ? notesOf(result, t) : [];

  return (
    <Pane pad={16} gap={16} title={t("chain.title")}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-20">
        <Stack gap={8}>
          <Verdict result={result} />
          {key?.configured && (
            <Hint>
              {t("chain.key")}{" "}
              <Code color="text">{key.fingerprint?.slice(0, 6) ?? ""}…</Code> ·{" "}
              {t("chain.checkpoint", {
                minutes: key.checkpointIntervalMinutes,
              })}{" "}
              ·{" "}
              {key.anchorConfigured
                ? t("chain.anchor_on")
                : t("chain.anchor_off")}
              {anchorMatch(result, t)}
            </Hint>
          )}
          {key && !key.configured && (
            <Hint>
              {t.rich("chain.key_missing", {
                var: (chunks) => <Code color="text">{chunks}</Code>,
              })}
            </Hint>
          )}
          {posture.error != null && !key && (
            <DegradedSection
              title={t("chain.posture_unavailable")}
              onRetry={() => void posture.reload()}
            />
          )}
          {findings.map((line) => (
            <Status key={line} tone="down">
              {line}
            </Status>
          ))}
          {notes.map((line) => (
            <Hint key={line}>{line}</Hint>
          ))}
        </Stack>
        <Button icon="shield" loading={busy} onClick={() => void verify()}>
          {t("button.verify")}
        </Button>
      </div>
      {error != null && <ErrorBlock error={error} />}
    </Pane>
  );
}
