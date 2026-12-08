import {
  type ConductorBuilderMessage,
  conductorBuilderTurn,
  type ConductorBuilderTurnResult,
  type ConductorPersonCandidate,
  type ConductorPersonSuggestion,
  type ConductorTemplateProposal,
  type ConductorTemplateSlotMapping,
} from "@/lib/core/api";

/**
 * Builder fields newer kernels send (#2591, handoff §13). The core types
 * predate them; everything here is additive and absent on an older kernel.
 */

/** A directory hit; `similar` = found only by a part of the name. Such a
 *  candidate is a question to the operator, never preselected. */
export type BuilderPersonCandidate = ConductorPersonCandidate & {
  similar?: true;
};

export type BuilderPersonSuggestion = Omit<
  ConductorPersonSuggestion,
  "candidates"
> & { candidates: BuilderPersonCandidate[] };

/** Candidates for a name the builder passed on for a template people slot. */
export type TemplatePersonSuggestion = {
  templateId: string;
  slotKey: string;
  /** the name as the operator wrote it. */
  query: string;
  candidates: BuilderPersonCandidate[];
  partial: boolean;
};

/** "Meinst du …?" for a name the directory knows only as something close,
 *  or not at all (`similar` empty). `text` is the kernel's sentence in the
 *  operator's language. */
export type PersonQuestion = {
  query: string;
  similar: string[];
  text: string;
};

export type BuilderTemplateProposal = ConductorTemplateProposal & {
  /** names for the template's people slots, as written; never a mapping. */
  personNames?: Record<string, string>;
};

export type BuilderTurnResult = Omit<
  ConductorBuilderTurnResult,
  "personSuggestions" | "templateProposals"
> & {
  templateProposals?: BuilderTemplateProposal[];
  personSuggestions?: BuilderPersonSuggestion[];
  templatePersonSuggestions?: TemplatePersonSuggestion[];
  personQuestions?: PersonQuestion[];
};

type CoreTurnBody = Parameters<typeof conductorBuilderTurn>[0];

/**
 * `POST /builder/turn` with the UI locale, so the kernel writes its person
 * questions in the operator's language. The core helper passes the body on
 * as it is; its type only predates `locale`.
 */
export async function builderTurn(body: {
  graph: unknown;
  message: string;
  history?: ConductorBuilderMessage[];
  locale: string;
}): Promise<BuilderTurnResult> {
  const forwarded: CoreTurnBody = body;
  return conductorBuilderTurn(forwarded) as Promise<BuilderTurnResult>;
}

/** Names are compared as the kernel does: trimmed, case-insensitive. */
export function sameName(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function slotPickKey(templateId: string, slotKey: string): string {
  return `${templateId}:${slotKey}`;
}

/** The step and slot lookups a question about `query` answers. */
export function questionTargets(
  query: string,
  steps: readonly BuilderPersonSuggestion[],
  slots: readonly TemplatePersonSuggestion[],
): { steps: BuilderPersonSuggestion[]; slots: TemplatePersonSuggestion[] } {
  return {
    steps: steps.filter((entry) => sameName(entry.query, query)),
    slots: slots.filter((entry) => sameName(entry.query, query)),
  };
}

/** The candidate behind a name the question offers. */
export function candidateNamed(
  name: string,
  targets: {
    steps: readonly BuilderPersonSuggestion[];
    slots: readonly TemplatePersonSuggestion[];
  },
): BuilderPersonCandidate | undefined {
  return [...targets.steps, ...targets.slots]
    .flatMap((entry) => entry.candidates)
    .find((candidate) => candidate.displayName === name);
}

/** `true` when a question already covers this name. */
export function hasQuestion(
  query: string,
  questions: readonly PersonQuestion[],
): boolean {
  return questions.some((question) => sameName(question.query, query));
}

/**
 * The proposal's prefill with the people the operator picked for its slots.
 * Only picks are added: an unpicked slot stays empty (ADR 0252).
 */
export function prefillWithPeople(
  proposal: BuilderTemplateProposal,
  picks: Readonly<Record<string, ConductorPersonCandidate>>,
): ConductorTemplateSlotMapping {
  const people = Object.fromEntries(
    Object.keys(proposal.personNames ?? {}).flatMap((slotKey) => {
      const pick = picks[slotPickKey(proposal.templateId, slotKey)];
      return pick ? [[slotKey, pick.principalRef] as const] : [];
    }),
  );
  if (Object.keys(people).length === 0) return proposal.prefill;
  return {
    ...proposal.prefill,
    people: { ...proposal.prefill.people, ...people },
  };
}
