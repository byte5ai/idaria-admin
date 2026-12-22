"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  ErrorBlock,
  Field,
  Hint,
  Modal,
  Pane,
  Row,
  Select,
  Skeleton,
  Stack,
  Status,
  TextArea,
  TextInput,
  TextLink,
} from "@/components/ui";
import {
  approveSelfExtensionProposal,
  denySelfExtensionProposal,
  installSelfExtensionProposal,
  listSelfExtensionProposals,
  listSelfExtensionTemplates,
  proposeSelfExtension,
  type SelfExtensionProposalBody,
  type SelfExtensionProposalView,
  type SelfExtensionTemplateView,
} from "@/lib/core/api";
import type { JsonPatch } from "@/lib/core/builder-types";
import { useResource } from "@/lib/use-resource";

type StatusTone = "neutral" | "rest" | "ok" | "down";

const TONE: Record<SelfExtensionProposalView["status"], StatusTone> = {
  pending: "neutral",
  denied: "rest",
  approved: "neutral",
  installed: "ok",
  install_failed: "down",
};

function ProposeModal({
  pluginId,
  templates,
  mode,
  onClose,
  onDone,
}: {
  pluginId: string;
  templates: readonly SelfExtensionTemplateView[];
  mode: "spec" | "template";
  onClose: () => void;
  onDone: () => void;
}) {
  const t = useTranslations("plugins");
  const [rationale, setRationale] = useState("");
  const [patches, setPatches] = useState("");
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? "");
  const [params, setParams] = useState("{}");
  const [invalid, setInvalid] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(undefined);
  const template = templates.find((entry) => entry.id === templateId);

  const parse = (): SelfExtensionProposalBody | null => {
    try {
      const parsed: unknown = JSON.parse(mode === "spec" ? patches : params);
      if (mode === "spec") {
        if (!Array.isArray(parsed)) throw new Error("array");
        if (parsed.length === 0) {
          setInvalid(t("self.no_patches"));
          return null;
        }
        return { rationale, patches: parsed as JsonPatch[] };
      }
      if (
        parsed === null ||
        typeof parsed !== "object" ||
        Array.isArray(parsed)
      ) {
        throw new Error("object");
      }
      return {
        rationale,
        templateId,
        params: parsed as Record<string, unknown>,
      };
    } catch {
      setInvalid(
        t(mode === "spec" ? "self.invalid_patches" : "self.invalid_params"),
      );
      return null;
    }
  };

  const submit = async () => {
    setInvalid(undefined);
    setError(undefined);
    const body = parse();
    if (!body) return;
    setBusy(true);
    await proposeSelfExtension(pluginId, body)
      .then((proposal) => {
        onDone();
        return proposal;
      })
      .catch((cause: unknown) => setError(cause));
    setBusy(false);
  };

  const ready =
    rationale.trim().length > 0 &&
    (mode === "spec" ? patches.trim().length > 0 : templateId.length > 0);

  return (
    <Modal
      open
      width={520}
      title={t(mode === "spec" ? "self.propose_spec" : "self.propose_template")}
      description={t("self.intro")}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {t("button.cancel")}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!ready}
            onClick={() => void submit()}
          >
            {t("self.propose")}
          </Button>
        </>
      }
    >
      <Stack>
        {mode === "template" && (
          <Field label={t("self.template")} hint={template?.description}>
            <Select
              value={templateId}
              onChange={setTemplateId}
              options={templates.map((entry) => ({
                value: entry.id,
                label: entry.title,
                description: entry.id,
              }))}
            />
          </Field>
        )}
        <Field label={t("self.rationale")} required>
          <TextInput
            value={rationale}
            placeholder={t("self.rationale_placeholder")}
            onChange={(event) => setRationale(event.target.value)}
          />
        </Field>
        {mode === "spec" ? (
          <Field
            label={t("self.patches")}
            required
            hint={t("self.patches_hint")}
            error={invalid}
          >
            <TextArea
              mono
              rows={6}
              value={patches}
              onChange={(event) => setPatches(event.target.value)}
            />
          </Field>
        ) : (
          <Field label={t("self.params")} error={invalid}>
            <TextArea
              mono
              rows={3}
              value={params}
              onChange={(event) => setParams(event.target.value)}
            />
          </Field>
        )}
        {error !== undefined && <ErrorBlock error={error} />}
      </Stack>
    </Modal>
  );
}

function ProposalRow({
  proposal,
  templates,
  error,
  stale,
  onError,
  onReload,
  onChanged,
}: {
  proposal: SelfExtensionProposalView;
  templates: readonly SelfExtensionTemplateView[];
  /** Why the last action on this proposal was refused. */
  error: unknown;
  /** The list could not be read again, so the status shown may be outdated. */
  stale: boolean;
  onError: (error: unknown) => void;
  onReload: () => Promise<void>;
  onChanged: () => void;
}) {
  const t = useTranslations("plugins");
  const [denying, setDenying] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  // A failed action can change the proposal too: the kernel keeps a failed
  // installation on it, or another administrator was faster.
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    onError(undefined);
    const failure = await action()
      .then(() => undefined)
      .catch((cause: unknown) => cause);
    await onReload();
    onError(failure);
    setBusy(false);
  };

  // A failed installation may have replaced the package already: the page
  // reads the plugin again either way.
  const install = () =>
    run(() => installSelfExtensionProposal(proposal.id)).then(onChanged);

  const closed =
    proposal.status === "installed" || proposal.status === "install_failed";

  const template = templates.find((entry) => entry.id === proposal.templateId);
  const title =
    proposal.kind === "template"
      ? (template?.title ?? proposal.templateId)
      : t("self.patch_count", { count: proposal.patchCount ?? 0 });

  return (
    <Stack>
      <Stack gap={4}>
        <span className="flex justify-between gap-8">
          <span className="text-14 font-medium text-ink">{title}</span>
          <Status tone={TONE[proposal.status]}>
            {t(`self.status_${proposal.status}`)}
          </Status>
        </span>
        <span className="text-13 text-meta">
          {proposal.kind === "template" && proposal.templateId ? (
            <>
              {t("self.template")}{" "}
              <Code color="text">{proposal.templateId}</Code>
              {" · "}
            </>
          ) : null}
          „{proposal.rationale}“
        </span>
        {(proposal.decision !== "needs_approval" ||
          proposal.status === "pending") && (
          <Hint>{t(`self.decision_${proposal.decision}`)}</Hint>
        )}
      </Stack>
      {proposal.escalations.length > 0 && (
        <Stack gap={4}>
          <Status tone="down">{t("self.escalations")}</Status>
          {proposal.escalations.map((escalation) => (
            <Code
              key={`${escalation.dimension}:${escalation.item}`}
              size={12}
              color="meta"
            >
              {escalation.dimension}: {escalation.item}
            </Code>
          ))}
        </Stack>
      )}
      {proposal.invalidReason && (
        <Status tone="down" className="whitespace-normal!">
          {proposal.invalidReason}
        </Status>
      )}
      {proposal.denialReason &&
        proposal.escalations.length === 0 &&
        !proposal.invalidReason && (
          <Hint>{t("self.denied", { reason: proposal.denialReason })}</Hint>
        )}
      {proposal.installFailureReason && (
        <Status tone="down" className="wrap-anywhere whitespace-normal!">
          {t("self.install_failed", { reason: proposal.installFailureReason })}
        </Status>
      )}
      {proposal.status === "pending" &&
        (denying ? (
          <Stack gap={8}>
            <Field label={t("self.deny_reason")} required>
              <TextInput
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </Field>
            <Row gap={8}>
              <Button
                variant="danger"
                size={32}
                loading={busy}
                disabled={stale || reason.trim().length === 0}
                onClick={() =>
                  void run(() => denySelfExtensionProposal(proposal.id, reason))
                }
              >
                {t("self.confirm_deny")}
              </Button>
              <Button
                variant="ghost"
                size={32}
                onClick={() => setDenying(false)}
              >
                {t("button.cancel")}
              </Button>
            </Row>
          </Stack>
        ) : (
          <Row gap={8}>
            <Button
              size={32}
              loading={busy}
              disabled={stale}
              onClick={() =>
                void run(() => approveSelfExtensionProposal(proposal.id))
              }
            >
              {t("self.approve")}
            </Button>
            <Button variant="ghost" size={32} onClick={() => setDenying(true)}>
              {t("self.deny")}
            </Button>
          </Row>
        ))}
      {proposal.status === "approved" && (
        <Button
          size={32}
          loading={busy}
          disabled={stale}
          onClick={() => void install()}
        >
          {t("self.install")}
        </Button>
      )}
      {error !== undefined && !closed && <ErrorBlock error={error} />}
    </Stack>
  );
}

/** Proposals of an installed plugin. Escalations can never be approved. */
export function SelfExtensionPane({
  pluginId,
  canEditSpec = true,
  onChanged,
}: {
  pluginId: string;
  /** Only a plugin with a builder draft has a spec to patch. */
  canEditSpec?: boolean;
  onChanged: () => void;
}) {
  const t = useTranslations("plugins");
  const proposals = useResource(
    () => listSelfExtensionProposals(pluginId),
    [pluginId],
  );
  const templates = useResource(
    () =>
      listSelfExtensionTemplates(pluginId)
        .then((list) => list)
        .catch(() => [] as SelfExtensionTemplateView[]),
    [pluginId],
  );
  const [compose, setCompose] = useState<"spec" | "template" | null>(null);
  /** Proposal id → why its last action was refused. */
  const [failures, setFailures] = useState<Record<string, unknown>>({});
  const list = proposals.data ?? [];
  const offered = templates.data ?? [];
  const waiting = list.filter(
    (proposal) => proposal.status === "pending",
  ).length;

  // The kernel keeps proposals in memory: a restart drops them.
  const lost = Object.entries(failures).find(
    ([id, error]) =>
      error !== undefined && !list.some((proposal) => proposal.id === id),
  );

  return (
    <Pane
      lit
      title={t("self.title")}
      description={
        !proposals.data
          ? undefined
          : waiting > 0
            ? t("self.waiting", { count: waiting })
            : t("self.count", { count: list.length })
      }
      pad={16}
      gap={16}
    >
      <Stack>
        {proposals.loading && !proposals.data ? (
          <Skeleton height={64} />
        ) : proposals.error !== undefined && !proposals.data ? (
          <ErrorBlock
            error={proposals.error}
            what={t("self.load_failed")}
            onRetry={() => void proposals.reload()}
          />
        ) : list.length === 0 ? (
          <Hint>{t("self.empty")}</Hint>
        ) : (
          list.map((proposal) => (
            <ProposalRow
              key={proposal.id}
              proposal={proposal}
              templates={offered}
              error={failures[proposal.id]}
              stale={proposals.error !== undefined}
              onError={(error) =>
                setFailures((current) => ({ ...current, [proposal.id]: error }))
              }
              onReload={proposals.reload}
              onChanged={onChanged}
            />
          ))
        )}
        {lost && (
          <ErrorBlock
            error={lost[1]}
            what={t("self.lost")}
            todo={t("self.lost_next")}
          />
        )}
        {proposals.error !== undefined && proposals.data && (
          <ErrorBlock
            error={proposals.error}
            what={t("self.load_failed")}
            onRetry={() => void proposals.reload()}
          />
        )}
        <Row gap={14}>
          {canEditSpec && (
            <TextLink icon="plus" onClick={() => setCompose("spec")}>
              {t("self.propose_spec")}
            </TextLink>
          )}
          {offered.length > 0 && (
            <TextLink icon="plus" onClick={() => setCompose("template")}>
              {t("self.propose_template")}
            </TextLink>
          )}
        </Row>
      </Stack>
      {compose && (
        <ProposeModal
          pluginId={pluginId}
          templates={offered}
          mode={compose}
          onClose={() => setCompose(null)}
          onDone={() => {
            setCompose(null);
            setFailures({});
            void proposals.reload();
          }}
        />
      )}
    </Pane>
  );
}
