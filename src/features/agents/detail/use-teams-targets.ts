"use client";

import { useEffect, useState } from "react";

import {
  type AgentTeamsTargetsDto,
  getAgentTeamsTargets,
  loadAgentTeamsTargets,
  type TeamsChatOptionDto,
  type TeamsTargetListingDto,
} from "@/lib/core/agents";

/** Characters before a chat search is sent: one letter matches half a tenant. */
export const CHAT_SEARCH_MIN_LENGTH = 2;
const CHAT_SEARCH_DEBOUNCE_MS = 400;

/**
 * The tenant's team/chat directory (#2043). A large tenant answers
 * `reason: 'loading'` first; this asks again until both halves settled and
 * always ends in a state the picker can show. Loaded once per agent.
 */
export function useTeamsTargets(slug: string) {
  const [state, setState] = useState<{
    data: AgentTeamsTargetsDto | undefined;
    loading: boolean;
  }>({ data: undefined, loading: true });

  useEffect(() => {
    let cancelled = false;
    // Fetch-on-mount with polling is the point of this hook.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ data: undefined, loading: true });
    void loadAgentTeamsTargets(slug, {
      isCancelled: () => cancelled,
      fetchTargets: getAgentTeamsTargets,
      onUpdate: (dto) => setState({ data: dto, loading: false }),
    });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  return state;
}

export type ChatSearchState =
  | { phase: "idle" }
  | { phase: "searching"; query: string }
  | {
      phase: "done";
      query: string;
      chats: TeamsTargetListingDto<TeamsChatOptionDto>;
    };

/**
 * Find a chat by name: the server searches the tenant (`?q=`). The first
 * search in a large tenant pages through every chat once and answers
 * "still loading" meanwhile; later searches are immediate.
 */
export function useChatSearch(slug: string, text: string): ChatSearchState {
  const query = text.trim();
  const active = query.length >= CHAT_SEARCH_MIN_LENGTH;
  const [state, setState] = useState<ChatSearchState>({ phase: "idle" });

  useEffect(() => {
    if (!active) return undefined;
    let cancelled = false;
    const timer = setTimeout(() => {
      setState({ phase: "searching", query });
      void loadAgentTeamsTargets(slug, {
        query: { q: query },
        isCancelled: () => cancelled,
        fetchTargets: getAgentTeamsTargets,
        onUpdate: (dto) => {
          const stillLoading =
            !dto.chats.available && dto.chats.reason === "loading";
          if (!stillLoading)
            setState({ phase: "done", query, chats: dto.chats });
        },
      });
    }, CHAT_SEARCH_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [slug, query, active]);

  // A result belongs to the text it was searched for.
  if (!active) return { phase: "idle" };
  if (state.phase !== "idle" && state.query !== query) {
    return { phase: "searching", query };
  }
  return state;
}
