"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Code, Hint, Pane, Segmented, Skeleton, Status } from "@/components/ui";
import { cn } from "@/lib/cn";
import type {
  ExcerptMergeDetailDto,
  InconsistencyDetailDto,
  MergeCandidateDetailDto,
} from "@/lib/core/api";

import { clip } from "../shared/memory-quote";
import { useKnowledgeFormat } from "../shared/use-knowledge-format";
import { SEVERITY_TONE } from "./inconsistency-detail";
import { IssueStatusLabel } from "./issue-parts";
import { ISSUE_FILTERS, type IssueFilter } from "./maintenance-types";

export type IssueListPaneProps = {
  filter: IssueFilter;
  onFilter: (filter: IssueFilter) => void;
  loading: boolean;
  empty: boolean;
  emptyLabel: ReactNode;
  children: ReactNode;
};

/** Left column of the board: filter, then the rows. */
export function IssueListPane({
  filter,
  onFilter,
  loading,
  empty,
  emptyLabel,
  children,
}: IssueListPaneProps) {
  const t = useTranslations("maintenance");
  return (
    <Pane flush>
      <div className="flex flex-col gap-16 p-12">
        <Segmented
          aria-label={t("filter.label")}
          options={ISSUE_FILTERS.map((value) => ({
            value,
            label: t(`filter.${value}`),
          }))}
          value={filter}
          onChange={onFilter}
        />
      </div>
      {loading && empty ? (
        <div className="flex flex-col gap-10 px-14 pb-14">
          <Skeleton height={14} width="70%" />
          <Skeleton height={14} width="90%" />
          <Skeleton height={14} width="60%" />
        </div>
      ) : empty ? (
        <div className="px-14 pb-14">
          <Hint>{emptyLabel}</Hint>
        </div>
      ) : (
        children
      )}
    </Pane>
  );
}

function IssueRow({
  active,
  onSelect,
  lead,
  trailing,
  title,
  meta,
}: {
  active: boolean;
  onSelect: () => void;
  lead: ReactNode;
  trailing: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-current={active ? "true" : undefined}
      onClick={onSelect}
      className={cn(
        "flex w-full cursor-pointer flex-col gap-6 border-0 border-b border-b-line px-14 py-12 text-left hover:bg-ink/5",
        active ? "bg-lit" : "bg-transparent hover:bg-surface",
      )}
    >
      <span className="flex justify-between gap-8">
        {lead}
        <span className="text-12 text-meta">{trailing}</span>
      </span>
      <span
        className={cn(
          "text-14 leading-[1.45]",
          active ? "text-ink" : "text-text",
        )}
      >
        {title}
      </span>
      {meta && <span className="text-12 leading-[1.4] text-meta">{meta}</span>}
    </button>
  );
}

type RowProps<T> = {
  item: T;
  active: boolean;
  onSelect: () => void;
  showStatus: boolean;
};

export function InconsistencyRow({
  item,
  active,
  onSelect,
  showStatus,
}: RowProps<InconsistencyDetailDto>) {
  const t = useTranslations("maintenance");
  const format = useKnowledgeFormat();
  const a = item.mkA ? clip(item.mkA.props.summary, 48) : t("side.hidden");
  const b = item.mkB ? clip(item.mkB.props.summary, 48) : t("side.hidden");
  return (
    <IssueRow
      active={active}
      onSelect={onSelect}
      lead={
        <span className="flex items-center gap-10">
          <Status tone={SEVERITY_TONE[item.props.severity]}>
            {t(`severity.${item.props.severity}`)}
          </Status>
          {showStatus && <IssueStatusLabel status={item.props.status} />}
        </span>
      }
      trailing={format.relative(item.props.created_at)}
      title={item.props.summary}
      meta={`${a} ↔ ${b}`}
    />
  );
}

export function DuplicateRow({
  item,
  active,
  onSelect,
  showStatus,
}: RowProps<MergeCandidateDetailDto>) {
  const t = useTranslations("maintenance");
  const format = useKnowledgeFormat();
  return (
    <IssueRow
      active={active}
      onSelect={onSelect}
      lead={
        <span className="flex items-center gap-10">
          <Code size={12} color="text">
            {format.decimal(item.props.cosine_sim, 3)}
          </Code>
          {showStatus && <IssueStatusLabel status={item.props.status} />}
        </span>
      }
      trailing={format.relative(item.props.created_at)}
      title={
        item.mkA ? clip(item.mkA.props.summary, 90) : t("side.not_accessible")
      }
      meta={
        item.mkB ? clip(item.mkB.props.summary, 90) : t("side.not_accessible")
      }
    />
  );
}

export function ExcerptRow({
  item,
  active,
  onSelect,
  showStatus,
}: RowProps<ExcerptMergeDetailDto>) {
  const t = useTranslations("maintenance");
  const format = useKnowledgeFormat();
  return (
    <IssueRow
      active={active}
      onSelect={onSelect}
      lead={
        <span className="flex items-center gap-10">
          <Code size={12} color="text">
            {format.decimal(item.props.cosine_sim, 3)}
          </Code>
          {showStatus && <IssueStatusLabel status={item.props.status} />}
        </span>
      }
      trailing={format.relative(item.props.created_at)}
      title={
        item.excerptA
          ? clip(item.excerptA.props.text, 90)
          : t("side.excerpt_not_accessible")
      }
      meta={
        item.excerptB
          ? clip(item.excerptB.props.text, 90)
          : t("side.excerpt_not_accessible")
      }
    />
  );
}
