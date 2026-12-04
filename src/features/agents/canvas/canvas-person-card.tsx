"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";

import { agentInitials } from "@/features/workbench/chat-send";
import { cn } from "@/lib/cn";

import { CARD, CATEGORY } from "./canvas-nodes";
import {
  personCardContent,
  personCardFrame,
  type PersonCardVariant,
} from "./canvas-person-frame";

/** A person's card is wider than the other cards (`w-320`). */
const PERSON_CARD = CARD.replace("w-260", "w-320");

/** The picture on a person's card: large enough to know a colleague by. */
const PICTURE = 80;
const PICTURE_FRAME =
  "box-content block h-80 w-80 shrink-0 rounded-control border border-line-strong";

/** An agent's picture, or its initials when it has none or it fails. */
function Picture({ name, url }: { name: string; url: string | null }) {
  const [broken, setBroken] = useState(false);
  if (!url || broken) {
    return (
      <span
        aria-hidden
        className={cn(
          PICTURE_FRAME,
          "flex items-center justify-center bg-surface text-24 font-semibold text-ink",
        )}
      >
        {agentInitials(name)}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- proxied middleware avatar
    <img
      src={url}
      alt=""
      width={PICTURE}
      height={PICTURE}
      draggable={false}
      onError={() => setBroken(true)}
      className={cn(PICTURE_FRAME, "object-cover")}
    />
  );
}

export type PersonCardProps = {
  name: string;
  /** The one quiet line under the name: the area, or what kind of agent. */
  place: string | null;
  pictureUrl: string | null;
  /** The agent's own colour (`#RRGGBB`), where its identity sets one. */
  accentColor?: string | null;
  /** What screen readers call the card: name and area. */
  label: string;
  /**
   * `draft`: a proposed agent that does not exist yet. Dashed frame, a
   * little stepped back, and „Entwurf“ in the accessible name.
   */
  variant?: PersonCardVariant;
  selected?: boolean;
  dimmed?: boolean;
  /** A state beside the area: working, disabled. */
  state?: ReactNode;
  /**
   * What the card can do. Shown on hover, on keyboard focus and on the
   * selected card only, so a chart of people stays quiet.
   */
  actions?: ReactNode;
};

/**
 * A colleague's card: picture, name and area, nothing else. What the agent
 * is there for and who may use it stand in the inspector, one click away.
 * The height is `ORG_AGENT_HEIGHT`.
 */
export function PersonCard({
  name,
  place,
  pictureUrl,
  accentColor,
  label,
  variant = "agent",
  selected = false,
  dimmed = false,
  state,
  actions,
}: PersonCardProps) {
  const t = useTranslations("agent_org");
  const content = personCardContent(variant);
  return (
    <div
      role="group"
      aria-label={
        variant === "draft" ? t("person.draft_label", { label }) : label
      }
      className={cn(
        PERSON_CARD,
        CATEGORY.agent.bar,
        "group/person flex h-116 gap-14 py-14 pr-12 pl-16",
        personCardFrame(variant, selected),
        dimmed && "opacity-[.55]",
      )}
    >
      <span
        style={accentColor ? { borderColor: accentColor } : undefined}
        className={cn(
          "h-86 shrink-0 rounded-control border-b-2 border-transparent pb-3",
          content,
        )}
      >
        <Picture name={name} url={pictureUrl} />
      </span>
      <span className={cn("flex min-w-0 flex-1 flex-col gap-4 pt-10", content)}>
        <span
          title={name}
          className="overflow-hidden text-15 leading-20 font-medium text-ellipsis whitespace-nowrap text-ink"
        >
          {name}
        </span>
        <span className="flex items-center gap-6 overflow-hidden text-12 leading-16 whitespace-nowrap text-meta">
          {place && (
            <span className="overflow-hidden text-ellipsis text-text">
              {place}
            </span>
          )}
          {state}
        </span>
        <span className="flex-1" />
        {actions && (
          <span
            className={cn(
              "flex items-center justify-end gap-2 transition-opacity duration-200 ease-light",
              !selected &&
                "opacity-0 group-focus-within/person:opacity-100 group-hover/person:opacity-100",
            )}
          >
            {actions}
          </span>
        )}
      </span>
    </div>
  );
}
