/**
 * `draft`: an agent that does not exist yet (a plan's proposal). It has to
 * read as one at a glance, not only by a status word.
 */
export type PersonCardVariant = "agent" | "draft";

/** The frame of a person's card: lit when selected, dashed for a draft. */
export function personCardFrame(
  variant: PersonCardVariant,
  selected: boolean,
): string {
  const line = variant === "draft" ? "border-dashed" : "border-solid";
  return selected
    ? `border-[1.5px] ${line} border-ink bg-lit`
    : variant === "draft"
      ? `border ${line} border-line-strong bg-ground`
      : `border ${line} border-line-strong bg-surface`;
}

/** A draft's picture and words step back a little; a real agent's do not. */
export function personCardContent(variant: PersonCardVariant): string {
  return variant === "draft" ? "opacity-[.75]" : "";
}
