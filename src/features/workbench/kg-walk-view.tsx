"use client";

import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";

import { Code } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { KgWalkNode, KgWalkPayload } from "@/lib/core/chat-sessions";

import { Disclosure } from "./disclosure";

const WIDTH = 228;
const HEIGHT = 176;
const CENTER_X = WIDTH / 2;
const CENTER_Y = HEIGHT / 2;
const INNER = 14;
/** Leaves room for the labels beside the outer ring. */
const OUTER = 66;
/** Above this many marks the labels collide; the list below still names all. */
const LABEL_LIMIT = 12;
const REVEAL_MS = 600;

type Placed = KgWalkNode & { hop: number; x: number; y: number };

function hopsOf(walk: KgWalkPayload): Map<string, number> {
  const hops = new Map<string, number>(walk.rootIds.map((id) => [id, 0]));
  for (const edge of walk.edges) {
    const known = hops.get(edge.to);
    if (known === undefined || edge.hop < known) hops.set(edge.to, edge.hop);
  }
  return hops;
}

/** Roots at the center, each hop one ring further out. */
function place(walk: KgWalkPayload): { nodes: Placed[]; maxHop: number } {
  const hops = hopsOf(walk);
  const maxHop = Math.max(1, ...hops.values());
  const groups = new Map<number, KgWalkNode[]>();
  for (const node of walk.nodes) {
    const hop = hops.get(node.id) ?? 1;
    groups.set(hop, [...(groups.get(hop) ?? []), node]);
  }
  const step = (OUTER - INNER) / maxHop;
  const nodes = [...groups].flatMap(([hop, group]) =>
    group.map((node, index) => {
      const single = hop === 0 && group.length === 1;
      const radius = single ? 0 : INNER + hop * step;
      const angle = (index / group.length) * 2 * Math.PI + hop * 0.5;
      return {
        ...node,
        hop,
        x: CENTER_X + radius * Math.cos(angle),
        y: CENTER_Y + radius * Math.sin(angle),
      };
    }),
  );
  return { nodes, maxHop };
}

function useReveal(maxHop: number) {
  const [hop, setHop] = useState(() =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ? maxHop : 0,
  );
  useEffect(() => {
    if (hop >= maxHop) return undefined;
    const timer = window.setTimeout(() => setHop(hop + 1), REVEAL_MS);
    return () => window.clearTimeout(timer);
  }, [hop, maxHop]);
  return hop;
}

function useKindLabel() {
  const t = useTranslations("workbench");
  return (kind: string) => {
    const key = `walk.kind.${kind.replace(/(?<=[a-z])(?=[A-Z])/g, "_").toLowerCase()}`;
    return t.has(key) ? t(key) : kind;
  };
}

function kindCounts(
  nodes: readonly KgWalkNode[],
  label: (kind: string) => string,
): string {
  const counts = new Map<string, number>();
  for (const node of nodes) {
    const name = label(node.kind);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].map(([name, count]) => `${name} ${count}`).join(" · ");
}

function NodeLabel({ node, label }: { node: Placed; label: string }) {
  const offset = node.hop === 0 ? 11 : 9;
  const dx = node.x - CENTER_X;
  const dy = node.y - CENTER_Y;
  const beside = Math.abs(dx) > 12;
  const anchor = beside ? (dx > 0 ? "start" : "end") : "middle";
  const x = node.x + (beside ? Math.sign(dx) * offset : 0);
  const y = beside ? node.y + 4 : node.y + (dy < 0 ? -offset : offset + 8);
  return (
    <text
      x={x}
      y={y}
      textAnchor={anchor}
      className={cn(
        "stroke-surface stroke-[3px] text-11 [paint-order:stroke]",
        node.hop === 0 ? "fill-ink" : "fill-meta",
      )}
    >
      {label}
    </text>
  );
}

function LegendRing({ dashed }: { dashed?: boolean }) {
  return (
    <svg aria-hidden="true" width="10" height="10" viewBox="0 0 10 10">
      <circle
        cx="5"
        cy="5"
        r="4"
        strokeWidth="1"
        strokeDasharray={dashed ? "2 2" : undefined}
        className="fill-none stroke-ink"
      />
    </svg>
  );
}

function NodeList({
  nodes,
  walk,
  maxHop,
}: {
  nodes: readonly Placed[];
  walk: KgWalkPayload;
  maxHop: number;
}) {
  const t = useTranslations("workbench");
  const kindLabel = useKindLabel();
  const hops = Array.from({ length: maxHop + 1 }, (_, hop) => hop);
  return (
    <div className="flex max-h-280 flex-col gap-10 overflow-y-auto">
      {hops.map((hop) => (
        <section key={hop} className="flex flex-col gap-4">
          <h4 className="m-0 text-12 font-medium text-meta">
            {t(hop === 0 ? "walk.hop_roots" : "walk.hop", { hop })}
          </h4>
          <ul className="m-0 flex list-none flex-col gap-4 p-0">
            {nodes
              .filter((node) => node.hop === hop)
              .map((node) => {
                const edge = walk.edges.find((entry) => entry.to === node.id);
                return (
                  <li key={node.id} className="flex flex-col text-13 text-text">
                    <span className="wrap-anywhere">
                      {node.label}
                      {node.inserted && (
                        <span className="text-12 text-meta">
                          {" "}
                          · {t("walk.new")}
                        </span>
                      )}
                    </span>
                    <span className="flex flex-wrap gap-x-8 text-12 text-meta">
                      <span>{kindLabel(node.kind)}</span>
                      {node.score !== undefined && (
                        <Code size={11} color="meta">
                          {node.score.toFixed(2)}
                        </Code>
                      )}
                      {edge && (
                        <Code size={11} color="meta">
                          {edge.type}
                        </Code>
                      )}
                    </span>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** The walk of the latest turn. Marks are rings: only idaria is a dot. */
export function KgWalkView({ walk }: { walk: KgWalkPayload }) {
  const t = useTranslations("workbench");
  const kindLabel = useKindLabel();
  const { nodes, maxHop } = useMemo(() => place(walk), [walk]);
  const hop = useReveal(maxHop);
  const byId = useMemo(
    () => new Map(nodes.map((node) => [node.id, node])),
    [nodes],
  );
  const inserted = nodes.filter((node) => node.inserted).length;
  const found = nodes.length - inserted;
  const labelled = nodes.length <= LABEL_LIMIT;
  return (
    <div className="flex min-w-0 flex-col gap-8">
      <p className="m-0 text-13 leading-[1.45] text-text">
        {t("walk.summary", { found, inserted })}
      </p>
      <svg
        role="img"
        aria-label={t("walk.graph_label")}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-auto w-full"
      >
        {walk.edges.map((edge) => {
          const from = byId.get(edge.from);
          const to = byId.get(edge.to);
          if (!from || !to || edge.hop > hop) return null;
          return (
            <line
              key={`${edge.from}-${edge.to}-${edge.type}`}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              strokeWidth={1}
              className={edge.inserted ? "stroke-ink" : "stroke-line-strong"}
            />
          );
        })}
        {nodes
          .filter((node) => node.hop <= hop)
          .map((node) => (
            <circle
              key={node.id}
              cx={node.x}
              cy={node.y}
              r={node.hop === 0 ? 6 : 4}
              strokeWidth={node.hop === 0 ? 1.5 : 1}
              strokeDasharray={node.inserted ? "2 2" : undefined}
              className={
                node.hop === 0 || node.inserted
                  ? "fill-surface stroke-ink"
                  : "fill-surface stroke-text"
              }
            >
              <title>{`${node.label} (${node.kind})`}</title>
            </circle>
          ))}
        {nodes
          .filter((node) => node.hop <= hop && (labelled || node.hop === 0))
          .map((node) => (
            <NodeLabel key={node.id} node={node} label={kindLabel(node.kind)} />
          ))}
      </svg>
      <div className="flex flex-wrap items-center gap-x-12 gap-y-4 text-12 text-meta">
        <span className="inline-flex items-center gap-6">
          <LegendRing />
          {t("walk.legend_known")}
        </span>
        <span className="inline-flex items-center gap-6">
          <LegendRing dashed />
          {t("walk.legend_new")}
        </span>
      </div>
      <span className="text-12 text-meta">{kindCounts(nodes, kindLabel)}</span>
      <Disclosure label={t("walk.list")}>
        <NodeList nodes={nodes} walk={walk} maxHop={maxHop} />
      </Disclosure>
    </div>
  );
}
