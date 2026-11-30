"use client";

import { useState } from "react";

import { Monogram } from "@/components/ui";

import { agentInitials } from "./chat-send";

/** An agent's picture, or its initials when it has none or it fails to load. */
export function AgentAvatar({
  name,
  url,
  alt,
}: {
  name: string;
  url: string | null | undefined;
  /** Set where the picture says something the name beside it does not. */
  alt?: string;
}) {
  const [broken, setBroken] = useState(false);
  if (!url || broken) {
    return (
      <span aria-hidden={alt ? undefined : true}>
        <Monogram size={28}>{agentInitials(name)}</Monogram>
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- proxied middleware avatar
    <img
      src={url}
      alt={alt ?? ""}
      width={28}
      height={28}
      onError={() => setBroken(true)}
      className="box-content block h-28 w-28 shrink-0 rounded-menu border border-line object-cover"
    />
  );
}
