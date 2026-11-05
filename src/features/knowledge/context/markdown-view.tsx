"use client";

import Markdown from "react-markdown";

const ELEMENTS = {
  h1: "m-0 text-20 font-medium text-ink",
  h2: "m-0 text-16 font-medium text-ink",
  h3: "m-0 text-14 font-medium text-ink",
  p: "m-0 text-14 leading-[1.5] text-text",
  ul: "m-0 flex list-disc flex-col gap-4 pl-20 text-14 text-text",
  ol: "m-0 flex list-decimal flex-col gap-4 pl-20 text-14 text-text",
  code: "font-mono text-13 text-ink",
  pre: "m-0 overflow-auto rounded-editor bg-surface p-12",
  blockquote: "m-0 border-l border-l-line-strong pl-12",
} as const;

const components = Object.fromEntries(
  Object.entries(ELEMENTS).map(([tag, className]) => {
    const Tag = tag as keyof typeof ELEMENTS;
    function Element({ children }: { children?: React.ReactNode }) {
      return <Tag className={className}>{children}</Tag>;
    }
    Element.displayName = `Markdown.${tag}`;
    return [tag, Element];
  }),
);

/** Notes are data: images stay out, so a note cannot trigger a request. */
export function MarkdownView({ source }: { source: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-10">
      <Markdown components={components} disallowedElements={["img"]}>
        {source}
      </Markdown>
    </div>
  );
}
