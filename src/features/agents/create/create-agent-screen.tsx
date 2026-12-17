"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { useSession } from "@/components/shell/session-provider";
import {
  Button,
  ErrorBlock,
  Page,
  PageHeader,
  Pane,
  Row,
  type StepItem,
  WizardSteps,
} from "@/components/ui";
import { Disclosure } from "@/features/workbench/disclosure";
import { setAgentAvailability } from "@/lib/core/agent-availability";
import { runAgentCreateFlow } from "@/lib/core/agent-create-flow";
import { getAgentIdentity, saveAgentIdentity } from "@/lib/core/agent-identity";
import {
  type AgentTemplatePrefillDto,
  getAgentTemplatePrefill,
  listAgentTemplates,
} from "@/lib/core/agent-templates";
import {
  createAdminAgent,
  listAdminAgents,
  listAgentPluginCatalog,
  patchAdminAgent,
  replaceAgentPlugins,
  STANDARD_BLUEPRINT,
} from "@/lib/core/agents";
import { runtimeUnavailableCause } from "@/lib/core/runtime-readiness";
import { useResource } from "@/lib/use-resource";

import { saveAvailability } from "../detail/availability-logic";
import { type CreateFailure, isSlugTaken } from "../list/create-flow";
import { CreateOutcome } from "../list/create-outcome";
import {
  BLANK,
  templateKey,
  TemplateSourceField,
} from "../list/create-template-fields";
import { AgentRuntimeSetupState } from "../shared/agent-runtime-setup-state";
import { useBroadReachConfirm } from "../shared/broad-reach";
import { useErrorText } from "../shared/use-error-text";
import {
  FOR_EVERYONE,
  freeSlug,
  onlyFor,
  OTHER_AREA,
  personalityFor,
  programsFor,
  type Tone,
} from "./create-logic";
import { StepArea } from "./step-area";
import { StepPrograms } from "./step-programs";
import { StepTask } from "./step-task";
import { type Audience, StepTry } from "./step-try";

const STEPS = ["area", "task", "programs", "try"] as const;
type Step = (typeof STEPS)[number];
const LIST_PATH = "/agents/all";

function detailHref(slug: string) {
  return `${LIST_PATH}/${encodeURIComponent(slug)}`;
}

function sameIds(a: ReadonlySet<string>, b: ReadonlySet<string>) {
  return a.size === b.size && [...a].every((id) => b.has(id));
}

/**
 * Creates a standard agent in four questions. The agent is created after the
 * third, enabled but reachable only by its creator: a draft cannot be talked
 * to. Who else may reach it is the last decision.
 */
export function CreateAgentScreen() {
  const t = useTranslations("agent_create");
  const router = useRouter();
  const errorText = useErrorText();
  const broadReach = useBroadReachConfirm();
  const { identity } = useSession();
  const email = identity.kind === "authed" ? identity.user.email : null;

  const agents = useResource(() => listAdminAgents());
  const catalog = useResource(() => listAgentPluginCatalog());
  const templates = useResource(() => listAgentTemplates());

  const [step, setStep] = useState<Step>("area");
  const [area, setArea] = useState<string | null>(null);
  const [source, setSource] = useState(BLANK);
  const [prefill, setPrefill] = useState<AgentTemplatePrefillDto | null>(null);
  const [prefillError, setPrefillError] = useState<unknown>(undefined);
  const latestSource = useRef(BLANK);
  const [name, setName] = useState("");
  // `null`: not written by the person yet, the area's suggestion stands.
  const [task, setTask] = useState<string | null>(null);
  const [tone, setTone] = useState<Tone>("friendly");
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [audience, setAudience] = useState<Audience>("me");
  const [created, setCreated] = useState<{
    slug: string;
    plugins: ReadonlySet<string>;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(undefined);
  const [failure, setFailure] = useState<{
    result: CreateFailure;
    cause: unknown;
  } | null>(null);

  const agentName = name.trim();
  const taskText =
    task ??
    prefill?.identity.instructions ??
    (area !== null && area !== OTHER_AREA ? t(`area.${area}_task`) : "");
  const selected = templates.data?.find((item) => templateKey(item) === source);
  const templateBlocked =
    source !== BLANK && (prefill === null || !selected?.blueprint_available);

  async function chooseSource(key: string) {
    latestSource.current = key;
    setSource(key);
    setPrefill(null);
    setPrefillError(undefined);
    setTone("friendly");
    const template = templates.data?.find((item) => templateKey(item) === key);
    if (!template) return;
    await getAgentTemplatePrefill(template.plugin_id, template.template_id)
      .then((loaded) => {
        if (latestSource.current !== key) return;
        setPrefill(loaded);
        setName((current) => current || loaded.agent.name);
        if (loaded.identity.personality) setTone("template");
      })
      .catch((cause: unknown) => {
        if (latestSource.current === key) setPrefillError(cause);
      });
  }

  function toggle(id: string) {
    setChosen((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  /** `false` when the person declined the broad-reach confirmation. */
  async function grant(slug: string, ids: readonly string[]) {
    const done = await broadReach.guard(agentName, (confirm) =>
      replaceAgentPlugins(
        slug,
        ids.map((id) => ({ id, enabled: true })),
        { confirmBroadReach: confirm },
      ).then(() => true),
    );
    return done === true;
  }

  async function create(creator: string) {
    let cause: unknown;
    const remember = (thrown: unknown): never => {
      cause = thrown;
      throw thrown;
    };
    const list = await listAdminAgents();
    const outcome = await runAgentCreateFlow(
      {
        slug: freeSlug(
          agentName,
          list.agents.map((agent) => agent.slug),
        ),
        agent: {
          name: agentName,
          ...(prefill?.agent.description
            ? { description: prefill.agent.description }
            : {}),
          blueprint: prefill?.agent.blueprint ?? STANDARD_BLUEPRINT,
        },
        identity: {
          short_description: prefill?.identity.short_description ?? null,
          long_description: prefill?.identity.long_description ?? null,
          verbosity: prefill?.identity.verbosity ?? null,
          quality: prefill?.identity.quality ?? null,
          ...(prefill ? { language: prefill.identity.language } : {}),
          // The agent's own name counts, not the template's.
          display_name: null,
          accent_color: null,
          instructions: taskText.trim(),
          personality: personalityFor(
            tone,
            prefill?.identity.personality ?? null,
          ),
        },
        availability: onlyFor(creator),
        pluginIds: [...chosen],
        enable: true,
      },
      {
        createDraft: (input) => createAdminAgent(input).catch(remember),
        saveIdentity: (slug, value) =>
          saveAgentIdentity(slug, value).catch(remember),
        setAvailability: (slug, value) =>
          setAgentAvailability(slug, value).catch(remember),
        grant: (slug, ids) => grant(slug, ids).catch(remember),
        enable: (slug) =>
          patchAdminAgent(slug, { status: "enabled" }).catch(remember),
      },
    );
    if (outcome.ok) {
      setCreated({ slug: outcome.slug, plugins: chosen });
      setStep("try");
      return;
    }
    if (outcome.failedStep === "create") throw cause;
    setFailure({ result: outcome, cause });
  }

  /** The agent exists already: the person came back to change something. */
  async function update(agent: NonNullable<typeof created>) {
    const { identity: saved } = await getAgentIdentity(agent.slug);
    await saveAgentIdentity(agent.slug, {
      display_name: saved.display_name,
      short_description: saved.short_description,
      long_description: saved.long_description,
      accent_color: saved.accent_color,
      verbosity: saved.verbosity ?? null,
      quality: saved.quality,
      instructions: taskText.trim(),
      personality: personalityFor(tone, prefill?.identity.personality ?? null),
      expected_revision: saved.revision,
    });
    await patchAdminAgent(agent.slug, { name: agentName });
    if (!sameIds(chosen, agent.plugins)) {
      // Declined: nothing was granted, the choice stays open on this step.
      if (!(await grant(agent.slug, [...chosen]))) return;
      setCreated({ ...agent, plugins: chosen });
    }
    setStep("try");
  }

  async function finish(slug: string) {
    if (audience === "everyone") {
      const saved = await broadReach.guard(agentName, (confirm) =>
        saveAvailability(slug, FOR_EVERYONE, undefined, confirm).then(
          () => true,
        ),
      );
      if (!saved) return;
    }
    router.push(detailHref(slug));
  }

  async function run(op: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    await op().catch((cause: unknown) => setError(cause));
    setBusy(false);
  }

  function next() {
    if (step === "area") setStep("task");
    else if (step === "task") setStep("programs");
    else if (step === "programs") {
      if (created) void run(() => update(created));
      else if (email) void run(() => create(email));
    } else if (created) void run(() => finish(created.slug));
  }

  const index = STEPS.indexOf(step);
  const ready = {
    area: area !== null && !templateBlocked,
    task: agentName !== "" && taskText.trim() !== "",
    programs: email !== null,
    try: created !== null,
  }[step];
  const meta: Record<Step, string | undefined> = {
    area: area !== null && index > 0 ? t(`area.${area}_name`) : undefined,
    task: index > 1 ? agentName : undefined,
    programs:
      index > 2 ? t("programs.count", { count: chosen.size }) : undefined,
    try: undefined,
  };
  const items: StepItem[] = STEPS.map((value, position) => ({
    label: t(`step.${value}`),
    meta: meta[value] ?? t(`step.${value}_hint`),
    state:
      position < index ? "done" : position === index ? "current" : "pending",
  }));

  const setupCause = agents.error
    ? runtimeUnavailableCause(agents.error)
    : null;
  const breadcrumbs = [
    { label: t("page.agents"), href: LIST_PATH },
    { label: t("page.title") },
  ];

  if (setupCause !== null) {
    return (
      <Page>
        <PageHeader title={t("page.title")} breadcrumbs={breadcrumbs} />
        <AgentRuntimeSetupState cause={setupCause} />
      </Page>
    );
  }

  if (failure) {
    return (
      <Page>
        <PageHeader title={t("page.title")} breadcrumbs={breadcrumbs} />
        <Pane>
          <CreateOutcome
            result={failure.result}
            cause={failure.cause}
            onClose={() => router.push(LIST_PATH)}
            onOpen={(slug) => router.push(detailHref(slug))}
          />
        </Pane>
      </Page>
    );
  }

  const nextLabel = {
    area: t("button.next"),
    task: t("button.next"),
    programs: created
      ? t("button.save_and_try")
      : t("button.create", { name: agentName }),
    try: t(audience === "everyone" ? "button.release" : "button.finish"),
  }[step];

  return (
    <Page>
      {broadReach.dialog}
      <PageHeader
        title={t(`${step}.title`, { name: agentName })}
        breadcrumbs={breadcrumbs}
        description={t(`${step}.description`, { name: agentName })}
      />
      <WizardSteps steps={items} />
      {step === "area" && (
        <>
          <StepArea value={area} onChange={setArea} />
          {created === null && (templates.data?.length ?? 0) > 0 && (
            <Disclosure
              label={t("area.template")}
              defaultOpen={source !== BLANK}
            >
              <div className="max-w-[72ch]">
                <TemplateSourceField
                  templates={templates.data}
                  templatesError={templates.error}
                  source={source}
                  selected={selected}
                  prefillError={prefillError}
                  disabled={false}
                  onChoose={(key) => void chooseSource(key)}
                />
              </div>
            </Disclosure>
          )}
        </>
      )}
      {step === "task" && (
        <StepTask
          name={name}
          task={taskText}
          tone={tone}
          hasTemplateTone={Boolean(prefill?.identity.personality)}
          onName={setName}
          onTask={setTask}
          onTone={setTone}
        />
      )}
      {step === "programs" && (
        <StepPrograms
          programs={
            catalog.data && programsFor(catalog.data.items, area, prefill)
          }
          error={catalog.error}
          chosen={chosen}
          disabled={busy}
          onToggle={toggle}
          onRetry={() => void catalog.reload()}
        />
      )}
      {step === "try" && created && (
        <StepTry
          slug={created.slug}
          name={agentName}
          area={area}
          audience={audience}
          disabled={busy}
          onAudience={setAudience}
        />
      )}
      {error !== undefined && (
        <ErrorBlock
          error={error}
          what={isSlugTaken(error) ? t("error.name_taken") : errorText(error)}
        />
      )}
      <div className="border-t border-t-line pt-20">
        <Row justify="between">
          {index === 0 ? (
            <Button variant="ghost" href={LIST_PATH}>
              {t("button.cancel")}
            </Button>
          ) : (
            <Button
              disabled={busy}
              onClick={() => {
                setError(undefined);
                setStep(step === "try" ? "task" : (STEPS[index - 1] ?? "area"));
              }}
            >
              {t(step === "try" ? "button.adjust" : "button.back")}
            </Button>
          )}
          <Button
            variant="primary"
            iconRight={step === "try" ? undefined : "arrow-right"}
            disabled={!ready}
            loading={busy}
            onClick={next}
          >
            {nextLabel}
          </Button>
        </Row>
      </div>
    </Page>
  );
}
