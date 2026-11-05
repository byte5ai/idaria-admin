"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";

import {
  Button,
  Code,
  ErrorBlock,
  Fact,
  Field,
  InlineNotice,
  Modal,
  Segmented,
  Select,
  Stack,
  TextArea,
  TextInput,
} from "@/components/ui";
import {
  ApiError,
  type MemoryPromoteMode,
  type MemoryPromoteTier,
  type MemoryPromotionReceipt,
  promoteMemory,
} from "@/lib/core/api";

import { CharCount } from "../shared/char-count";
import { agentTierRoot, type PromoteSource, tierRoot } from "./context-paths";

const REASON_MAX = 1000;

export type PromoteModalProps = {
  source: PromoteSource;
  /** Known team keys of this agent, offered as suggestions. */
  teamKeys: readonly string[];
  onClose: () => void;
  onPromoted: (receipt: MemoryPromotionReceipt) => void;
};

/** Lifts one note into a wider tier of the same agent. Never across agents. */
export function PromoteModal({
  source,
  teamKeys,
  onClose,
  onPromoted,
}: PromoteModalProps) {
  const t = useTranslations("memory_context");
  const suggestionsId = useId();
  const tiers: MemoryPromoteTier[] =
    source.axis === "channel" ? ["team", "agent"] : ["agent"];
  const [tier, setTier] = useState<MemoryPromoteTier>(tiers[0] ?? "agent");
  const [teamKey, setTeamKey] = useState(teamKeys[0] ?? "");
  const [targetPath, setTargetPath] = useState(source.relPath);
  const [mode, setMode] = useState<MemoryPromoteMode>("copy");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(undefined);

  const trimmedReason = reason.trim();
  const trimmedKey = teamKey.trim();
  const trimmedPath = targetPath.trim();
  const needsKey = tier === "team";
  const ready =
    trimmedReason.length > 0 &&
    trimmedPath.length > 0 &&
    (!needsKey || trimmedKey.length > 0);

  const sourcePath = `${tierRoot(source)}/${source.relPath}`;
  const target =
    tier === "agent"
      ? `${agentTierRoot(source.agentSlug)}/${trimmedPath}`
      : `${tierRoot({
          agentSlug: source.agentSlug,
          axis: "team",
          ctxKey: trimmedKey || "…",
        })}/${trimmedPath}`;

  const submit = async () => {
    setBusy(true);
    setError(undefined);
    await promoteMemory(source.agentSlug, {
      source: {
        axis: source.axis,
        ctxKey: source.ctxKey,
        path: source.relPath,
      },
      target: {
        tier,
        ...(needsKey ? { ctxKey: trimmedKey } : {}),
        ...(trimmedPath === source.relPath ? {} : { path: trimmedPath }),
      },
      mode,
      reason: trimmedReason,
    })
      .then((receipt) => {
        onPromoted(receipt);
        return receipt;
      })
      .catch((cause: unknown) => setError(cause));
    setBusy(false);
  };

  const failure = () => {
    if (error instanceof ApiError && error.status === 403) {
      return t("promote.forbidden");
    }
    if (error instanceof ApiError && error.status === 404) {
      return t("promote.unavailable");
    }
    return undefined;
  };

  return (
    <Modal
      open
      width={620}
      title={t("promote.title")}
      description={t("promote.description")}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {t("button.cancel")}
          </Button>
          <Button
            variant={mode === "move" ? "danger" : "primary"}
            loading={busy}
            disabled={!ready}
            onClick={() => void submit()}
          >
            {t(`promote.submit_${mode}`)}
          </Button>
        </>
      }
    >
      <Stack>
        <Fact label={t("promote.source")}>
          <Code size={12} color="text">
            {sourcePath}
          </Code>
        </Fact>
        <Fact label={t("promote.target_preview")}>
          <Code size={12}>{target}</Code>
        </Fact>
        <Field label={t("promote.tier")}>
          <Select
            aria-label={t("promote.tier")}
            value={tier}
            onChange={setTier}
            disabled={tiers.length === 1}
            options={tiers.map((value) => ({
              value,
              label: t(`promote.tier_${value}`),
            }))}
          />
        </Field>
        <Field label={t("promote.mode")}>
          <Segmented
            aria-label={t("promote.mode")}
            options={[
              { value: "copy" as const, label: t("promote.mode_copy") },
              { value: "move" as const, label: t("promote.mode_move") },
            ]}
            value={mode}
            onChange={setMode}
          />
        </Field>
        {mode === "move" && (
          <InlineNotice tone="warn" title={t("promote.move_warning")} />
        )}
        {needsKey && (
          <Field
            label={t("promote.team_key")}
            required
            hint={t("promote.team_key_hint")}
          >
            <TextInput
              mono
              list={suggestionsId}
              value={teamKey}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => setTeamKey(event.target.value)}
            />
          </Field>
        )}
        <datalist id={suggestionsId}>
          {teamKeys.map((key) => (
            <option key={key} value={key} />
          ))}
        </datalist>
        <Field label={t("promote.target_path")} required>
          <TextInput
            mono
            value={targetPath}
            spellCheck={false}
            onChange={(event) => setTargetPath(event.target.value)}
          />
        </Field>
        <Field
          label={t("promote.reason")}
          required
          hint={t("promote.reason_hint")}
          aside={<CharCount value={reason} max={REASON_MAX} />}
        >
          <TextArea
            value={reason}
            rows={2}
            maxLength={REASON_MAX}
            placeholder={t("promote.reason_placeholder")}
            onChange={(event) => setReason(event.target.value)}
          />
        </Field>
        {error !== undefined && <ErrorBlock error={error} what={failure()} />}
      </Stack>
    </Modal>
  );
}
