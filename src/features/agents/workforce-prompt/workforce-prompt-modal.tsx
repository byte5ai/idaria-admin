"use client";

import { useTranslations } from "next-intl";
import { useCallback, useMemo, useState } from "react";

import {
  AgentDot,
  Button,
  ErrorBlock,
  Field,
  Hint,
  Modal,
  ResultReceipt,
  Row,
  Stack,
  TextArea,
} from "@/components/ui";

import { useBroadReachConfirm } from "../shared/broad-reach";
import { useErrorText } from "../shared/use-error-text";
import {
  compileWorkforcePlan,
  generateWorkforcePlan,
  runWorkforceStep,
  type WorkforcePlan,
  type WorkforcePlanResult,
} from "./workforce-plan-api";
import {
  countRuns,
  hasBlockingIssue,
  initialRuns,
  type StepRun,
  withRunState,
} from "./workforce-plan-logic";
import {
  type WorkforceNames,
  WorkforcePlanPreview,
  WorkforceStepList,
} from "./workforce-plan-preview";

const MAX_PROMPT_CHARS = 8000;

type Phase = "prompt" | "thinking" | "preview" | "applying" | "done";

type Planned = WorkforcePlanResult & { plan: WorkforcePlan };

const isPlanned = (result: WorkforcePlanResult): result is Planned =>
  result.plan !== null;

export type WorkforcePromptModalProps = {
  /** Names of the agents the instance has, by slug. */
  agentNames: ReadonlyMap<string, string>;
  /** Names of the grantable capabilities, by id. */
  capabilityNames: ReadonlyMap<string, string>;
  /** After steps ran: the canvas reads everything again. */
  onApplied: () => Promise<void>;
  onClose: () => void;
};

/**
 * Prompt to workforce: a prompt becomes a workforce plan (a model writes it,
 * as an operator job), the operator reads and changes it, and only then the
 * steps run, one call of an existing operator route after the other. A
 * failed step stops the run; compiling again lists what is still missing.
 */
export function WorkforcePromptModal({
  agentNames,
  capabilityNames,
  onApplied,
  onClose,
}: WorkforcePromptModalProps) {
  const t = useTranslations("agent_workforce");
  const errorText = useErrorText("error", "agent_workforce");
  const broadReach = useBroadReachConfirm();
  const [phase, setPhase] = useState<Phase>("prompt");
  const [prompt, setPrompt] = useState("");
  const [result, setResult] = useState<Planned | null>(null);
  const [runs, setRuns] = useState<readonly StepRun[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [checking, setChecking] = useState(false);

  const names = useMemo<WorkforceNames>(
    () => ({
      agent: (slug) =>
        result?.plan.agents.find((agent) => agent.slug === slug)?.name ??
        agentNames.get(slug) ??
        slug,
      capability: (id) => capabilityNames.get(id) ?? id,
    }),
    [result, agentNames, capabilityNames],
  );

  const show = useCallback((next: WorkforcePlanResult) => {
    if (!isPlanned(next)) return false;
    setResult(next);
    setRuns(initialRuns(next.steps));
    return true;
  }, []);

  const generate = async () => {
    const text = prompt.trim();
    if (!text) return;
    const back = result ? "preview" : "prompt";
    setError(null);
    setPhase("thinking");
    await generateWorkforcePlan(text, result?.plan)
      .then((next) => {
        show(next);
        setPrompt("");
        setPhase("preview");
      })
      .catch((cause: unknown) => {
        setError(cause);
        setPhase(back);
      });
  };

  /** An edit shows at once; the kernel then says what it means. */
  const edit = async (plan: WorkforcePlan) => {
    if (!result) return;
    setResult({ ...result, plan });
    setError(null);
    setChecking(true);
    await compileWorkforcePlan(plan)
      .then(show)
      .catch((cause: unknown) => setError(cause));
    setChecking(false);
  };

  const apply = async () => {
    if (!result) return;
    setError(null);
    setPhase("applying");
    let current = initialRuns(result.steps);
    setRuns(current);
    for (const { step, state } of current) {
      if (state !== "pending") continue;
      current = withRunState(current, step.id, "running");
      setRuns(current);
      const outcome = await broadReach
        .guard(names.agent(step.agent), (confirm) =>
          runWorkforceStep(step, confirm).then(() => true),
        )
        .then((ran) => (ran ? null : t("step.declined")))
        .catch((cause: unknown) => errorText(cause));
      current = withRunState(
        current,
        step.id,
        outcome === null ? "done" : "failed",
        outcome ?? undefined,
      );
      setRuns(current);
      if (outcome !== null) break;
    }
    await onApplied().catch(() => undefined);
    setPhase("done");
  };

  /** After a partial run: what the plan still needs, as a new preview. */
  const resume = async () => {
    if (!result) return;
    setError(null);
    setChecking(true);
    await compileWorkforcePlan(result.plan)
      .then((next) => {
        if (show(next)) setPhase("preview");
      })
      .catch((cause: unknown) => setError(cause));
    setChecking(false);
  };

  const counts = countRuns(runs);
  const runnable = runs.filter((run) => run.state === "pending").length;
  const blocked = result ? hasBlockingIssue(result.issues) : true;
  const working = phase === "thinking" || phase === "applying";

  const promptField = (
    <Field
      label={t(result ? "prompt.follow_up_label" : "prompt.label")}
      hint={t(result ? "prompt.follow_up_hint" : "prompt.hint")}
    >
      <TextArea
        rows={result ? 2 : 6}
        value={prompt}
        maxLength={MAX_PROMPT_CHARS}
        disabled={working}
        placeholder={t(
          result ? "prompt.follow_up_placeholder" : "prompt.placeholder",
        )}
        onChange={(event) => setPrompt(event.target.value)}
      />
    </Field>
  );

  const footer =
    phase === "done" ? (
      <>
        {counts.failed > 0 && (
          <Button disabled={checking} onClick={() => void resume()}>
            {t("button.resume")}
          </Button>
        )}
        <Button variant="primary" onClick={onClose}>
          {t("button.done")}
        </Button>
      </>
    ) : (
      <>
        <Button
          variant="ghost"
          disabled={phase === "applying"}
          onClick={onClose}
        >
          {t("button.cancel")}
        </Button>
        <Button
          variant={result ? "secondary" : "primary"}
          disabled={working || prompt.trim().length === 0}
          onClick={() => void generate()}
        >
          {t(result ? "button.change_plan" : "button.generate")}
        </Button>
        {result && (
          <Button
            variant="primary"
            disabled={working || checking || blocked || runnable === 0}
            onClick={() => void apply()}
          >
            {t("button.apply", { count: runnable })}
          </Button>
        )}
      </>
    );

  return (
    <>
      <Modal
        open
        width={result ? 1120 : 640}
        onClose={working ? undefined : onClose}
        title={t("modal.title")}
        description={t("modal.description")}
        footer={footer}
      >
        <Stack gap={16}>
          {error !== null && (
            <ErrorBlock what={errorText(error)} error={error} />
          )}
          {phase === "thinking" && (
            <Row gap={10} align="center">
              <AgentDot size={18} thinking label={t("thinking.label")} />
              <span className="text-14 text-text">{t("thinking.label")}</span>
            </Row>
          )}
          {phase === "done" && (
            <>
              <ResultReceipt
                applied={t("result.applied", { count: counts.done })}
                skipped={
                  counts.skipped > 0
                    ? t("result.skipped", { count: counts.skipped })
                    : undefined
                }
                failed={
                  counts.failed > 0
                    ? t("result.failed", { count: counts.failed })
                    : undefined
                }
                note={t(
                  counts.failed > 0 ? "result.note_failed" : "result.note_ok",
                )}
              />
              <WorkforceStepList runs={runs} names={names} />
            </>
          )}
          {phase === "applying" && (
            <WorkforceStepList runs={runs} names={names} />
          )}
          {(phase === "preview" || phase === "thinking") && result && (
            <WorkforcePlanPreview
              result={result}
              runs={runs}
              names={names}
              disabled={working || checking}
              onChange={(plan) => void edit(plan)}
            />
          )}
          {(phase === "prompt" || phase === "preview") && promptField}
          {phase === "prompt" && <Hint>{t("prompt.safety")}</Hint>}
        </Stack>
      </Modal>
      {broadReach.dialog}
    </>
  );
}
