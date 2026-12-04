import type {
  WorkforceIssue,
  WorkforcePlan,
  WorkforcePlanAgent,
  WorkforceStep,
} from "./workforce-plan-api";

export type StepState = "pending" | "running" | "done" | "failed" | "skipped";

export type StepRun = {
  step: WorkforceStep;
  state: StepState;
  /** The route's message for a failed step. */
  error?: string;
};

/** Every step as it stands before a run: what cannot run here is skipped. */
export function initialRuns(steps: readonly WorkforceStep[]): StepRun[] {
  return steps.map((step) => ({
    step,
    state: step.request ? "pending" : "skipped",
  }));
}

export function withRunState(
  runs: readonly StepRun[],
  id: string,
  state: StepState,
  error?: string,
): StepRun[] {
  return runs.map((run) =>
    run.step.id === id
      ? { step: run.step, state, ...(error !== undefined ? { error } : {}) }
      : run,
  );
}

export type RunCounts = { done: number; failed: number; skipped: number };

export function countRuns(runs: readonly StepRun[]): RunCounts {
  const count = (state: StepState) =>
    runs.filter((run) => run.state === state).length;
  return {
    done: count("done"),
    failed: count("failed"),
    // What did not run after a failure counts as skipped too.
    skipped: count("skipped") + count("pending"),
  };
}

export const hasBlockingIssue = (issues: readonly WorkforceIssue[]): boolean =>
  issues.some((issue) => issue.severity === "error");

/** The steps that create an agent tell which entries of the plan are new. */
export function newAgentSlugs(steps: readonly WorkforceStep[]): Set<string> {
  return new Set(
    steps
      .filter((step) => step.kind === "agent.create")
      .map((step) => step.agent),
  );
}

export function updateAgent(
  plan: WorkforcePlan,
  slug: string,
  change: Partial<WorkforcePlanAgent>,
): WorkforcePlan {
  return {
    ...plan,
    agents: plan.agents.map((agent) =>
      agent.slug === slug ? { ...agent, ...change } : agent,
    ),
  };
}

export function withoutCapability(
  plan: WorkforcePlan,
  slug: string,
  capability: string,
): WorkforcePlan {
  const agent = plan.agents.find((entry) => entry.slug === slug);
  if (!agent) return plan;
  return updateAgent(plan, slug, {
    capabilities: agent.capabilities.filter((id) => id !== capability),
  });
}

/**
 * Take an agent out of the plan. Relations that named it go with it when the
 * agent was new: they would point at nothing. An existing agent stays a valid
 * end of a relation.
 */
export function withoutAgent(
  plan: WorkforcePlan,
  slug: string,
  isNew: boolean,
): WorkforcePlan {
  const agents = plan.agents.filter((agent) => agent.slug !== slug);
  if (!isNew) return { ...plan, agents };
  return {
    ...plan,
    agents,
    teams: plan.teams
      .filter((team) => team.lead !== slug)
      .map((team) => ({
        ...team,
        members: team.members.filter((member) => member !== slug),
      }))
      .filter((team) => team.members.length > 0),
    consultations: plan.consultations.filter(
      (pair) => pair.from !== slug && pair.to !== slug,
    ),
    open_points: plan.open_points.filter((point) => point.agent !== slug),
  };
}

export function withoutConsultation(
  plan: WorkforcePlan,
  from: string,
  to: string,
): WorkforcePlan {
  return {
    ...plan,
    consultations: plan.consultations.filter(
      (pair) => !(pair.from === from && pair.to === to),
    ),
  };
}

/** The persona axes an agent sets, strongest deviation from neutral first. */
export function personaAxes(
  agent: WorkforcePlanAgent,
): { axis: string; value: number }[] {
  return Object.entries(agent.persona?.axes ?? {})
    .map(([axis, value]) => ({ axis, value }))
    .sort((a, b) => Math.abs(b.value - 50) - Math.abs(a.value - 50));
}

export type PlanTreeNode = { slug: string; children: PlanTreeNode[] };

/**
 * The plan as an org chart, top down: a lead above its members, every agent
 * without a lead a root of its own. Leads and members the plan only names
 * (existing agents) are nodes too. A slug appears once, so a cycle the check
 * has not refused yet cannot loop.
 */
export function planTree(plan: WorkforcePlan): PlanTreeNode[] {
  const membersOf = new Map(
    plan.teams.map((team) => [team.lead, team.members] as const),
  );
  const led = new Set(plan.teams.flatMap((team) => team.members));
  const slugs = [
    ...new Set([
      ...plan.agents.map((agent) => agent.slug),
      ...plan.teams.flatMap((team) => [team.lead, ...team.members]),
    ]),
  ];
  const placed = new Set<string>();
  const node = (slug: string): PlanTreeNode[] => {
    if (placed.has(slug)) return [];
    placed.add(slug);
    return [{ slug, children: (membersOf.get(slug) ?? []).flatMap(node) }];
  };
  const roots = slugs.filter((slug) => !led.has(slug)).flatMap(node);
  // Whatever a cycle kept from being a root still has to be shown.
  return [...roots, ...slugs.flatMap(node)];
}
