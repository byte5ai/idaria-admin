"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  AgentDot,
  Button,
  Code,
  ErrorBlock,
  Field,
  Hint,
  InlineNotice,
  Page,
  PageHeader,
  Pane,
  Row,
  Select,
  Stack,
  Status,
  TextArea,
  TextInput,
  TextLink,
} from "@/components/ui";
import { type CatalogEntry } from "@/features/mcp/catalog/catalog-api";
import { CatalogMatchCard } from "@/features/mcp/catalog/catalog-card";
import { CatalogWizard } from "@/features/mcp/catalog/catalog-wizard";
import {
  type ConductorBuilderMessage,
  conductorBuilderTurn,
  type ConductorGraphPatch,
  type ConductorMissingCapability,
  type ConductorPersonCandidate,
  type ConductorPersonSuggestion,
  type ConductorTemplate,
  type ConductorTemplateProposal,
  type ConductorValidationResult,
  fetchConductorTemplates,
  publishConductorWorkflow,
  resolveConductorText,
} from "@/lib/core/api";
import { FLOWS_CHAT_DRAFT_KEY } from "@/lib/core/chat-cache-key";
import { useResource } from "@/lib/use-resource";

import { apiCode, codedErrors, type CodedMessage, safeJson } from "./api";
import { useCodedText } from "./coded-text";
import { ConnectMcpModal } from "./connect-mcp-modal";
import {
  describeActionId,
  EMPTY_GRAPH,
  slugifyLive,
  storeHandoff,
  storeProposal,
} from "./graph";
import {
  resetStepPrincipal,
  setStepActionId,
  setStepPrincipal,
  stepChannel,
} from "./graph-edits";
import { mcpServerOfAction } from "./mcp-pick";
import { type PublishedWorkflow, PublishState } from "./publish-state";
import { useCatalogs } from "./use-catalogs";
import { useClickGuard } from "./use-click-guard";

type ChatItem = {
  role: "user" | "assistant";
  text: string;
  patches?: ConductorGraphPatch[];
  validation?: ConductorValidationResult;
  applyErrors?: string[];
  templateProposals?: ConductorTemplateProposal[];
  missingCapabilities?: ConductorMissingCapability[];
  personSuggestions?: ConductorPersonSuggestion[];
  /** Local note after a click; no model turn behind it. */
  system?: boolean;
};

type PickedPerson = {
  candidate: ConductorPersonCandidate;
  previousChannel: string | null;
};

type Draft = {
  items: ChatItem[];
  graph: unknown;
  slug: string;
  name: string;
  connected: Record<string, string>;
  picked: Record<string, PickedPerson>;
};

const STORE_KEY = FLOWS_CHAT_DRAFT_KEY;

const EMPTY_DRAFT: Draft = {
  items: [],
  graph: EMPTY_GRAPH,
  slug: "",
  name: "",
  connected: {},
  picked: {},
};

function loadDraft(): Draft | null {
  const stored = window.localStorage.getItem(STORE_KEY);
  if (!stored) return null;
  const parsed = safeJson(stored) as Partial<Draft> | undefined;
  return parsed && Array.isArray(parsed.items)
    ? { ...EMPTY_DRAFT, ...parsed }
    : null;
}

function slotCoverage(
  template: ConductorTemplate,
  proposal: ConductorTemplateProposal,
): { filled: number; total: number } {
  let filled = 0;
  let total = 0;
  const kinds = ["agents", "actions", "roles", "events", "channels"] as const;
  for (const kind of kinds) {
    for (const slot of template.slots[kind] ?? []) {
      total += 1;
      if (proposal.prefill[kind]?.[slot.key]?.trim()) filled += 1;
    }
  }
  for (const slot of template.slots.text ?? []) {
    total += 1;
    if (proposal.prefill.text?.[slot.key]?.trim()) filled += 1;
  }
  return { filled, total };
}

function MissingCard({
  item,
  connected,
  frozen,
  actions,
  onPick,
  onConnect,
  onReset,
  catalog,
}: {
  item: ConductorMissingCapability;
  connected?: string;
  frozen: boolean;
  actions: readonly string[];
  onPick: (actionId: string) => void;
  /** Opens the inline MCP connect; a server id jumps to that server's tools. */
  onConnect: (serverId?: string) => void;
  onReset: () => void;
  /** ADR 0418 — the catalog card for this item's query; absent: plain path. */
  catalog?: {
    connected: boolean;
    onStart: (entry: CatalogEntry) => void;
    onSkip: () => void;
  };
}) {
  const t = useTranslations("workflows");
  if (item.kind === "agent") {
    return (
      <Hint>
        {t("chat.missing_agent")} <Code size={13}>{item.ref}</Code>
      </Hint>
    );
  }
  if (connected) {
    return (
      <Row gap={8}>
        <Status tone="ok">{t("chat.connected", { step: item.stepId })}</Status>
        <Code size={13} color="text">
          {describeActionId(connected).label}
        </Code>
        {mcpServerOfAction(connected) && (
          <TextLink
            onClick={() => onConnect(mcpServerOfAction(connected) ?? undefined)}
          >
            {t("chat.mcp_change")}
          </TextLink>
        )}
        <TextLink onClick={onReset}>{t("chat.reset")}</TextLink>
      </Row>
    );
  }
  const plain = (
    <Row gap={8}>
      <Button size={32} disabled={frozen} onClick={() => onConnect()}>
        {t("chat.connect_mcp")}
      </Button>
      {actions.length > 0 && (
        <Select
          searchable
          disabled={frozen}
          className="w-260"
          aria-label={t("chat.pick_tool")}
          placeholder={t("chat.pick_tool")}
          onChange={(actionId: string) => onPick(actionId)}
          options={actions.map((action) => ({
            value: action,
            label: describeActionId(action).label,
            mono: true,
          }))}
        />
      )}
    </Row>
  );
  return (
    <Stack gap={6}>
      <Hint>
        {t("chat.missing_action")} <Code size={13}>{item.ref}</Code>
      </Hint>
      {catalog && item.suggestedQuery.trim() ? (
        <CatalogMatchCard
          query={item.suggestedQuery}
          connected={catalog.connected}
          frozen={frozen}
          onConnect={catalog.onStart}
          onOther={() => onConnect()}
          onSkip={catalog.onSkip}
          fallback={plain}
        />
      ) : (
        plain
      )}
    </Stack>
  );
}

function PersonCard({
  suggestion,
  picked,
  frozen,
  onPick,
  onReset,
}: {
  suggestion: ConductorPersonSuggestion;
  picked?: PickedPerson;
  frozen: boolean;
  onPick: (candidate: ConductorPersonCandidate) => void;
  onReset: () => void;
}) {
  const t = useTranslations("workflows");
  const { query, stepId, candidates, partial } = suggestion;
  if (picked) {
    return (
      <Row gap={8}>
        <Status tone="ok">
          {t("chat.person_applied", { name: picked.candidate.displayName })}
        </Status>
        <TextLink onClick={onReset}>{t("chat.reset")}</TextLink>
      </Row>
    );
  }
  return (
    <Stack gap={6}>
      <Hint>{t("chat.person_query", { query, step: stepId })}</Hint>
      {candidates.length === 0 ? (
        <Hint>{t("chat.person_none")}</Hint>
      ) : (
        <Row gap={6}>
          {candidates.map((candidate) => (
            <Button
              key={`${candidate.channelType}:${candidate.principalRef}`}
              size={32}
              disabled={frozen}
              onClick={() => onPick(candidate)}
            >
              {[
                candidate.displayName,
                candidate.hint ?? candidate.email,
                candidate.channelType,
              ]
                .filter(Boolean)
                .join(" · ")}
            </Button>
          ))}
        </Row>
      )}
      {partial && <Hint>{t("chat.person_partial")}</Hint>}
    </Stack>
  );
}

export function ChatScreen() {
  const t = useTranslations("workflows");
  const codedText = useCodedText();
  const locale = useLocale();
  const router = useRouter();
  const guard = useClickGuard();
  const catalogs = useCatalogs();
  const templates = useResource(() => fetchConductorTemplates(), []);

  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [hydrated, setHydrated] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>(undefined);
  const [connectFor, setConnectFor] = useState<{
    item: ConductorMissingCapability;
    serverId?: string;
  } | null>(null);
  // ADR 0418 — catalog wizard and per-query card state (connected / skipped).
  const [catalogWizard, setCatalogWizard] = useState<{
    catalogId: string;
    query: string;
  } | null>(null);
  const [catalogState, setCatalogState] = useState<
    Record<string, "connected" | "skipped">
  >({});
  /** One card per query: the first missing action that names it. */
  const catalogFor = (
    capability: ConductorMissingCapability,
    index: number,
    all: readonly ConductorMissingCapability[],
  ) => {
    const query = capability.suggestedQuery.trim().toLowerCase();
    const first =
      all.findIndex(
        (other) => other.suggestedQuery.trim().toLowerCase() === query,
      ) === index;
    if (!query || !first || catalogState[query] === "skipped") return undefined;
    return {
      connected: catalogState[query] === "connected",
      onStart: (entry: CatalogEntry) =>
        setCatalogWizard({ catalogId: entry.catalogId, query }),
      onSkip: () =>
        setCatalogState((current) => ({ ...current, [query]: "skipped" })),
    };
  };
  const [publishing, setPublishing] = useState(false);
  const [published, setPublished] = useState<PublishedWorkflow | null>(null);
  const [publishFailure, setPublishFailure] = useState<unknown>(undefined);
  const [publishErrors, setPublishErrors] = useState<CodedMessage[]>([]);

  useEffect(() => {
    const stored = loadDraft();
    // One-shot hydration; the server cannot read browser storage.

    if (stored) setDraft(stored);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (draft.items.length === 0 && !draft.slug && !draft.name) {
      window.localStorage.removeItem(STORE_KEY);
      return;
    }
    window.localStorage.setItem(STORE_KEY, JSON.stringify(draft));
  }, [draft, hydrated]);

  const update = useCallback(
    (patch: Partial<Draft> | ((current: Draft) => Partial<Draft>)) =>
      setDraft((current) => ({
        ...current,
        ...(typeof patch === "function" ? patch(current) : patch),
      })),
    [],
  );

  const { items, graph, slug, name, connected, picked } = draft;

  const summary = useMemo(() => {
    const shape = (graph ?? {}) as {
      steps?: unknown[];
      triggers?: { kind?: string }[];
    };
    return {
      steps: Array.isArray(shape.steps) ? shape.steps.length : 0,
      trigger: shape.triggers?.[0]?.kind ?? "manual",
    };
  }, [graph]);

  const lastValidation = useMemo(
    () => [...items].reverse().find((item) => item.validation)?.validation,
    [items],
  );

  const lastAssistant = useMemo(() => {
    const reversed = [...items].reverse();
    return reversed.find((item) => item.role === "assistant" && !item.system);
  }, [items]);

  const missing = lastAssistant?.missingCapabilities ?? [];
  const unresolved = missing.filter(
    (item) => item.kind === "agent" || !connected[item.stepId],
  );

  const send = async () => {
    const message = input.trim();
    if (!message || busy || !guard()) return;
    const history: ConductorBuilderMessage[] = items
      .filter((item) => !item.system)
      .map(({ role, text }) => ({ role, text }));
    setBusy(true);
    setFailure(undefined);
    update((current) => ({
      items: [...current.items, { role: "user", text: message }],
    }));
    await conductorBuilderTurn({ graph, message, history })
      .then((turn) => {
        setInput("");
        update((current) => ({
          graph: turn.graph,
          items: [
            ...current.items,
            {
              role: "assistant",
              text: turn.reply,
              patches: turn.patches,
              validation: turn.validation,
              applyErrors: turn.applyErrors,
              templateProposals: turn.templateProposals?.slice(0, 3),
              missingCapabilities: turn.missingCapabilities,
              personSuggestions: turn.personSuggestions,
            },
          ],
        }));
        return turn;
      })
      .catch((error: unknown) => {
        setFailure(error);
        update((current) => ({ items: current.items.slice(0, -1) }));
      });
    setBusy(false);
  };

  const note = (text: string) => ({
    role: "assistant" as const,
    text,
    system: true,
  });

  const pickTool = (item: ConductorMissingCapability, actionId: string) =>
    update((current) => ({
      graph: setStepActionId(current.graph, item.stepId, actionId),
      connected: { ...current.connected, [item.stepId]: actionId },
      items: [
        ...current.items,
        note(t("chat.connected_note", { action: actionId, step: item.stepId })),
      ],
    }));

  const resetTool = (item: ConductorMissingCapability) =>
    update((current) => {
      const { [item.stepId]: _removed, ...rest } = current.connected;
      return {
        graph: setStepActionId(current.graph, item.stepId, item.ref),
        connected: rest,
      };
    });

  const pickPerson = (
    suggestion: ConductorPersonSuggestion,
    candidate: ConductorPersonCandidate,
  ) =>
    update((current) => ({
      graph: setStepPrincipal(current.graph, suggestion.stepId, candidate),
      picked: {
        ...current.picked,
        [suggestion.stepId]: {
          candidate,
          previousChannel:
            current.picked[suggestion.stepId]?.previousChannel ??
            stepChannel(current.graph, suggestion.stepId),
        },
      },
    }));

  const resetPerson = (suggestion: ConductorPersonSuggestion) =>
    update((current) => {
      const { [suggestion.stepId]: entry, ...rest } = current.picked;
      return {
        graph: resetStepPrincipal(
          current.graph,
          suggestion.stepId,
          suggestion.query,
          entry?.previousChannel ?? null,
        ),
        picked: rest,
      };
    });

  const publish = async () => {
    setPublishing(true);
    setPublished(null);
    setPublishFailure(undefined);
    setPublishErrors([]);
    // A new workflow stays off until the operator enables it (PublishState).
    await publishConductorWorkflow({ slug, name, graph, enable: false })
      .then((result) => {
        setPublished({
          slug: result.workflow.slug,
          status: result.workflow.status,
        });
        return result;
      })
      .catch((error: unknown) => {
        const list = codedErrors(error);
        if (list.length > 0) setPublishErrors(list);
        else setPublishFailure(error);
      });
    setPublishing(false);
  };

  const applyProposal = (proposal: ConductorTemplateProposal) => {
    storeProposal(proposal);
    router.push("/flows/workflows?tab=templates");
  };

  const catalog = templates.data?.templates ?? [];

  return (
    <Page>
      <PageHeader
        title={t("chat.title")}
        breadcrumbs={[
          { label: t("breadcrumb.flows") },
          { label: t("title"), href: "/flows/workflows" },
          { label: t("chat.title") },
        ]}
        description={t("chat.description")}
      />
      <div className="grid items-start gap-20 min-[1000px]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Pane title={t("chat.conversation")}>
          <Stack gap={16}>
            {items.length === 0 && <Hint>{t("chat.empty")}</Hint>}
            {items.map((item, index) => (
              <Stack key={`${item.role}-${index}`} gap={6}>
                <span className="text-13 font-medium text-meta">
                  {item.role === "user" ? t("chat.you") : t("chat.builder")}
                </span>
                <p className="m-0 text-14 leading-[1.5] whitespace-pre-wrap text-text">
                  {item.text}
                </p>
                {item.patches && item.patches.length > 0 && (
                  <Hint>
                    {t("chat.operations", {
                      list: item.patches.map((patch) => patch.op).join(", "),
                    })}
                  </Hint>
                )}
                {item.applyErrors && item.applyErrors.length > 0 && (
                  <InlineNotice tone="warn" title={t("chat.apply_issues")}>
                    <ul className="m-0 list-disc pl-20">
                      {item.applyErrors.map((text) => (
                        <li key={text}>{text}</li>
                      ))}
                    </ul>
                  </InlineNotice>
                )}
                {item.validation &&
                  (item.validation.ok ? (
                    <Status tone="ok">{t("chat.valid")}</Status>
                  ) : (
                    <InlineNotice tone="warn" title={t("chat.invalid")}>
                      <ul className="m-0 list-disc pl-20">
                        {item.validation.errors.map((error) => (
                          <li key={`${error.code}-${error.message}`}>
                            <code className="font-mono">{error.code}</code>:{" "}
                            {error.message}
                          </li>
                        ))}
                      </ul>
                    </InlineNotice>
                  ))}
                {item === lastAssistant && (
                  <>
                    {(item.missingCapabilities ?? []).map(
                      (capability, index, all) => (
                        <MissingCard
                          catalog={catalogFor(capability, index, all)}
                          key={`${capability.stepId}-${capability.ref}`}
                          item={capability}
                          connected={connected[capability.stepId]}
                          frozen={busy}
                          actions={catalogs.actions}
                          onPick={(actionId) => pickTool(capability, actionId)}
                          onConnect={(serverId) =>
                            setConnectFor({ item: capability, serverId })
                          }
                          onReset={() => resetTool(capability)}
                        />
                      ),
                    )}
                    {(item.personSuggestions ?? []).map((suggestion) => (
                      <PersonCard
                        key={suggestion.stepId}
                        suggestion={suggestion}
                        picked={picked[suggestion.stepId]}
                        frozen={busy}
                        onPick={(candidate) =>
                          pickPerson(suggestion, candidate)
                        }
                        onReset={() => resetPerson(suggestion)}
                      />
                    ))}
                    {(item.templateProposals ?? []).map((proposal) => {
                      const template = catalog.find(
                        (entry) => entry.id === proposal.templateId,
                      );
                      if (!template) return null;
                      const coverage = slotCoverage(template, proposal);
                      return (
                        <Stack key={proposal.templateId} gap={6}>
                          <span className="text-14 font-medium text-ink">
                            {resolveConductorText(template.name, locale)} ·{" "}
                            {t("template.version", {
                              version: proposal.version,
                            })}
                          </span>
                          <Hint>{proposal.reason}</Hint>
                          <Hint>{t("chat.coverage", coverage)}</Hint>
                          <div>
                            <Button
                              size={32}
                              disabled={busy}
                              onClick={() => applyProposal(proposal)}
                            >
                              {t("chat.use_template")}
                            </Button>
                          </div>
                        </Stack>
                      );
                    })}
                  </>
                )}
              </Stack>
            ))}
            {busy && <AgentDot thinking size={18} label={t("chat.thinking")} />}
            {failure !== undefined && (
              <ErrorBlock
                error={failure}
                what={
                  apiCode(failure) === "conductor.builder_unavailable"
                    ? t("chat.unavailable")
                    : undefined
                }
              />
            )}
            <Field label={t("chat.message")}>
              <TextArea
                rows={3}
                placeholder={t("chat.placeholder")}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    (event.metaKey || event.ctrlKey)
                  ) {
                    void send();
                  }
                }}
              />
            </Field>
            <div>
              <Button
                variant="primary"
                loading={busy}
                disabled={busy || !input.trim()}
                onClick={() => void send()}
              >
                {t("chat.send")}
              </Button>
            </div>
          </Stack>
        </Pane>
        <Pane title={t("chat.draft")}>
          <Stack>
            <Hint>
              {t("chat.summary", {
                steps: summary.steps,
                trigger: summary.trigger,
              })}
            </Hint>
            {lastValidation &&
              (lastValidation.ok ? (
                <Status tone="ok">{t("chat.valid")}</Status>
              ) : (
                <Status tone="warn">{t("chat.invalid_short")}</Status>
              ))}
            {unresolved.length > 0 && (
              <Status tone="warn">
                {t("chat.missing_count", { count: unresolved.length })}
              </Status>
            )}
            <Field label={t("designer.name")}>
              <TextInput
                value={name}
                onChange={(event) => update({ name: event.target.value })}
              />
            </Field>
            <Field label={t("designer.slug")} hint={t("designer.slug_hint")}>
              <TextInput
                mono
                value={slug}
                onChange={(event) =>
                  update({ slug: slugifyLive(event.target.value) })
                }
              />
            </Field>
            <Row gap={8}>
              <Button
                variant="primary"
                loading={publishing}
                disabled={!slug || !name.trim() || publishing}
                onClick={() => void publish()}
              >
                {t("chat.publish")}
              </Button>
              <Button
                disabled={summary.steps === 0}
                onClick={() => {
                  storeHandoff({ graph, slug, name });
                  router.push("/flows/workflows/new");
                }}
              >
                {t("chat.show_in_designer")}
              </Button>
              <Button variant="ghost" onClick={() => setDraft(EMPTY_DRAFT)}>
                {t("chat.new_draft")}
              </Button>
            </Row>
            <Hint>{t("chat.persistence")}</Hint>
            {published && (
              <Stack gap={8}>
                <PublishState
                  workflow={published}
                  onEnabled={() =>
                    setPublished({ ...published, status: "enabled" })
                  }
                />
                <TextLink
                  icon="arrow-right"
                  href={`/flows/workflows/${published.slug}`}
                >
                  {t("chat.open_published")}
                </TextLink>
              </Stack>
            )}
            {publishErrors.length > 0 && (
              <InlineNotice tone="down" title={t("chat.publish_invalid")}>
                <ul className="m-0 list-disc pl-20">
                  {publishErrors.map((error) => (
                    <li key={`${error.code}-${error.message}`}>
                      <code className="font-mono">{error.code}</code>:{" "}
                      {codedText(error)}
                    </li>
                  ))}
                </ul>
              </InlineNotice>
            )}
            {publishFailure !== undefined && (
              <ErrorBlock
                error={publishFailure}
                what={
                  apiCode(publishFailure) === "conductor.slug_exists"
                    ? t("designer.slug_exists")
                    : undefined
                }
              />
            )}
          </Stack>
        </Pane>
      </div>
      {catalogWizard && (
        <CatalogWizard
          catalogId={catalogWizard.catalogId}
          onClose={() => setCatalogWizard(null)}
          onDone={() =>
            setCatalogState((current) => ({
              ...current,
              [catalogWizard.query]: "connected",
            }))
          }
        />
      )}
      {connectFor && (
        <ConnectMcpModal
          missingRef={connectFor.item.ref}
          initialServerId={connectFor.serverId}
          onClose={() => setConnectFor(null)}
          onResolve={(resolution) => {
            pickTool(connectFor.item, resolution.actionId);
            setConnectFor(null);
          }}
        />
      )}
    </Page>
  );
}
