"use client";

import { type ComponentProps, useMemo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { Pre } from "@/components/ui";
import { imagesAsLinks } from "@/features/shared/markdown-images";
import { stripCitationMarkers } from "@/lib/core/citations";

type Plugins = ComponentProps<typeof ReactMarkdown>["rehypePlugins"];
type Components = ComponentProps<typeof ReactMarkdown>["components"];

type HastNode = {
  type: string;
  value?: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
};

const MASKED =
  "border-b border-dashed border-b-status-warning text-status-warning";

/** Wraps every masked value. Longest first, so a longer term wins the scan. */
function maskedPlugin(terms: readonly string[]): NonNullable<Plugins> {
  const sorted = [...new Set(terms)]
    .filter((term) => term.trim().length > 0)
    .sort((a, b) => b.length - a.length);
  if (sorted.length === 0) return [];

  const split = (value: string): HastNode[] => {
    const parts: HastNode[] = [];
    let plain = "";
    let index = 0;
    while (index < value.length) {
      const term = sorted.find((entry) => value.startsWith(entry, index));
      if (term === undefined) {
        plain += value.charAt(index);
        index += 1;
      } else {
        if (plain) parts.push({ type: "text", value: plain });
        plain = "";
        parts.push({
          type: "element",
          tagName: "span",
          properties: { className: MASKED.split(" ") },
          children: [{ type: "text", value: term }],
        });
        index += term.length;
      }
    }
    if (plain) parts.push({ type: "text", value: plain });
    return parts;
  };

  const walk = (node: HastNode) => {
    if (!node.children) return;
    node.children = node.children.flatMap((child) => {
      if (child.type === "text" && child.value !== undefined) {
        return split(child.value);
      }
      walk(child);
      return [child];
    });
  };

  return [() => (tree: unknown) => walk(tree as HastNode)];
}

const MEASURE = "max-w-[64ch]";

/** Prose keeps the measure, tables may run wider. */
const COMPONENTS: Components = {
  p: ({ children }) => <p className={`m-0 ${MEASURE}`}>{children}</p>,
  h1: ({ children }) => (
    <h3 className={`m-0 text-18 font-medium ${MEASURE}`}>{children}</h3>
  ),
  h2: ({ children }) => (
    <h3 className={`m-0 text-18 font-medium ${MEASURE}`}>{children}</h3>
  ),
  h3: ({ children }) => (
    <h4 className={`m-0 text-15 font-medium ${MEASURE}`}>{children}</h4>
  ),
  ul: ({ children }) => (
    <ul className={`m-0 flex list-disc flex-col gap-4 pl-22 ${MEASURE}`}>
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className={`m-0 flex list-decimal flex-col gap-4 pl-22 ${MEASURE}`}>
      {children}
    </ol>
  ),
  blockquote: ({ children }) => (
    <blockquote
      className={`m-0 flex flex-col gap-8 border-l border-l-line-strong pl-14 text-text ${MEASURE}`}
    >
      {children}
    </blockquote>
  ),
  a: ({ children, href }) => (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="text-ink underline underline-offset-2"
    >
      {children}
    </a>
  ),
  code: ({ children, className }) =>
    className ? (
      <code className={className}>{children}</code>
    ) : (
      <code className="bg-transparent font-mono text-14 text-ink">
        {children}
      </code>
    ),
  pre: ({ children }) => (
    <Pre className="font-normal [&_code]:bg-transparent">{children}</Pre>
  ),
  table: ({ children }) => (
    <div className="min-w-0 overflow-x-auto">
      <table className="w-full border-collapse text-14 font-normal">
        {children}
      </table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border-b border-b-line-strong px-12 py-8 text-left text-13 font-medium whitespace-nowrap text-meta">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border-b border-b-line px-12 py-8 text-text tabular-nums">
      {children}
    </td>
  ),
};

/** The voice of idaria: `app-voice`, quieter than the interface. */
export function AnswerProse({
  source,
  maskedValues,
}: {
  source: string;
  maskedValues?: readonly string[];
}) {
  const plugins = useMemo(
    () => [imagesAsLinks, ...maskedPlugin(maskedValues ?? [])],
    [maskedValues],
  );
  const text = useMemo(() => stripCitationMarkers(source), [source]);
  return (
    <div className="flex min-w-0 flex-col gap-12 text-16 leading-[1.65] font-light text-ink">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={plugins}
        components={COMPONENTS}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
