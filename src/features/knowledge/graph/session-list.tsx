"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Code, Hint, Pane, SearchInput } from "@/components/ui";
import { cn } from "@/lib/cn";

import { useKnowledgeFormat } from "../shared/use-knowledge-format";
import type { SessionSummary, SessionView } from "./graph-types";
import { isLoaded, type Lazy } from "./use-lazy-cache";

export const ALL_SESSIONS = "__ALL__";
export const ALL_MEMORIES = "__MEMORIES__";

function ScopeRow({
  active,
  onClick,
  title,
  lead,
  trailing,
  meta,
}: {
  active: boolean;
  onClick: () => void;
  title: ReactNode;
  lead?: ReactNode;
  trailing?: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-current={active ? "true" : undefined}
      onClick={onClick}
      className={cn(
        "flex w-full cursor-pointer flex-col gap-6 border-0 border-b border-b-line px-14 py-12 text-left hover:bg-ink/5",
        active ? "bg-lit" : "bg-transparent hover:bg-surface",
      )}
    >
      {(lead || trailing) && (
        <span className="flex justify-between gap-8 text-12 text-meta">
          <span>{lead}</span>
          <span>{trailing}</span>
        </span>
      )}
      <span
        className={cn(
          "line-clamp-2 text-14 leading-[1.45] wrap-anywhere",
          active ? "text-ink" : "text-text",
        )}
      >
        {title}
      </span>
      {meta && <span className="text-12 leading-[1.4] text-meta">{meta}</span>}
    </button>
  );
}

function summarize(view: Lazy<SessionView> | undefined) {
  if (!isLoaded(view)) return { question: "", entities: 0, agents: [] };
  const question = String(
    view.turns[0]?.turn.props["userMessage"] ?? "",
  ).trim();
  const entities = new Set(
    view.turns.flatMap((turn) => turn.entities.map((entity) => entity.id)),
  ).size;
  const agents = new Set(
    view.turns.flatMap(({ turn }) => {
      const list = turn.props["agents"] ?? turn.props["invokedAgents"];
      return Array.isArray(list) ? list.map(String) : [];
    }),
  );
  return { question, entities, agents: [...agents].slice(0, 3) };
}

export type SessionListProps = {
  sessions: readonly SessionSummary[];
  views: Record<string, Lazy<SessionView>>;
  selected: string;
  filter: string;
  onFilter: (value: string) => void;
  onSelect: (scope: string) => void;
};

export function SessionList({
  sessions,
  views,
  selected,
  filter,
  onFilter,
  onSelect,
}: SessionListProps) {
  const t = useTranslations("graph");
  const format = useKnowledgeFormat();
  const needle = filter.trim().toLowerCase();
  const shown = needle
    ? sessions.filter((session) => {
        if (session.scope.toLowerCase().includes(needle)) return true;
        const view = views[session.scope];
        return (
          isLoaded(view) &&
          view.turns.some(({ turn }) =>
            String(turn.props["userMessage"] ?? "")
              .toLowerCase()
              .includes(needle),
          )
        );
      })
    : sessions;

  return (
    <Pane flush>
      <ScopeRow
        active={selected === ALL_SESSIONS}
        onClick={() => onSelect(ALL_SESSIONS)}
        title={t("scope.all_sessions")}
        meta={t("scope.all_sessions_hint", { count: sessions.length })}
      />
      <ScopeRow
        active={selected === ALL_MEMORIES}
        onClick={() => onSelect(ALL_MEMORIES)}
        title={t("scope.all_memories")}
        meta={t("scope.all_memories_hint")}
      />
      <div className="flex flex-col gap-8 border-b border-b-line p-12">
        <SearchInput
          label={t("scope.filter")}
          placeholder={t("scope.filter")}
          value={filter}
          onChange={(event) => onFilter(event.target.value)}
        />
        <Hint>
          {needle
            ? t("scope.filtered", {
                shown: shown.length,
                total: sessions.length,
              })
            : t("scope.count", { count: sessions.length })}
        </Hint>
      </div>
      <div className="max-h-[calc(100dvh-520px)] min-h-200 overflow-y-auto">
        {shown.map((session) => {
          const view = views[session.scope];
          const summary = summarize(view);
          return (
            <ScopeRow
              key={session.id}
              active={selected === session.scope}
              onClick={() => onSelect(session.scope)}
              lead={format.relative(session.lastAt)}
              trailing={t("scope.turn_entities", {
                turns: session.turnCount,
                entities: summary.entities,
              })}
              title={
                summary.question || (
                  <Code size={12} color="meta">
                    {session.scope}
                  </Code>
                )
              }
              meta={
                summary.agents.length > 0 ? (
                  <Code size={12} color="meta">
                    {summary.agents.join(" · ")}
                  </Code>
                ) : view === "missing" ? (
                  t("scope.session_missing")
                ) : undefined
              }
            />
          );
        })}
      </div>
    </Pane>
  );
}
