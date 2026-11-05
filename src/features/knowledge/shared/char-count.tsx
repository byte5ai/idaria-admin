"use client";

import { useKnowledgeFormat } from "./use-knowledge-format";

/** Length against the limit, in the `aside` of a `Field`. */
export function CharCount({ value, max }: { value: string; max: number }) {
  const { count } = useKnowledgeFormat();
  return (
    <span className="text-12 text-meta tabular-nums">
      {count(value.length)} / {count(max)}
    </span>
  );
}
