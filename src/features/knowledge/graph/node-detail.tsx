"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  ConfirmAction,
  CopyValue,
  ErrorBlock,
  Hint,
  IconButton,
  KeyValueRow,
  ListRow,
  Pane,
  Prose,
  Row,
  Segmented,
  Stack,
  TextLink,
} from "@/components/ui";
import { getMemoryAudit } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { removeMemory } from "../knowledge-api";
import { MemoryOwners } from "../memories/memory-owners";
import { clip, Quote } from "../shared/memory-quote";
import { useKnowledgeFormat } from "../shared/use-knowledge-format";
import {
  type GraphNode,
  type MemoryWithAncestors,
  nodeLabel,
} from "./graph-types";

const VALUE_MAX = 400;

function formatValue(value: unknown): string {
  if (typeof value === "string") return clip(value, VALUE_MAX);
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return clip(JSON.stringify(value) ?? String(value), VALUE_MAX);
}

function NodeList({
  nodes,
  onSelect,
}: {
  nodes: readonly GraphNode[];
  onSelect: (node: GraphNode) => void;
}) {
  return (
    <div className="flex flex-col">
      {nodes.map((node) => (
        <button
          key={node.id}
          type="button"
          onClick={() => onSelect(node)}
          className="flex w-full cursor-pointer flex-col gap-2 border-0 border-b border-b-line bg-transparent px-0 py-7 text-left hover:bg-surface"
        >
          <Code size={12} color="meta">
            {node.type}
          </Code>
          <span className="truncate text-13 text-text">{nodeLabel(node)}</span>
        </button>
      ))}
    </div>
  );
}

function Lifecycle({ node }: { node: GraphNode }) {
  const t = useTranslations("graph");
  const format = useKnowledgeFormat();
  return (
    <div>
      {node.tier && (
        <KeyValueRow label={t("node.tier")}>
          <Code>{node.tier}</Code>
        </KeyValueRow>
      )}
      {node.entryType && (
        <KeyValueRow label={t("node.entry_type")}>
          <Code>{node.entryType}</Code>
        </KeyValueRow>
      )}
      {node.decayScore !== undefined && (
        <KeyValueRow label={t("node.decay")}>
          {format.decimal(node.decayScore, 3)}
        </KeyValueRow>
      )}
      {node.accessCount !== undefined && (
        <KeyValueRow label={t("node.access_count")}>
          {format.count(node.accessCount)}
        </KeyValueRow>
      )}
      {node.significance !== undefined && node.significance !== null && (
        <KeyValueRow label={t("node.significance")}>
          {format.decimal(node.significance)}
        </KeyValueRow>
      )}
      {node.manuallyAuthored && (
        <KeyValueRow label={t("node.manual")}>
          {t("node.manual_boost")}
        </KeyValueRow>
      )}
    </div>
  );
}

function Provenance({
  node,
  provenance,
  onSelect,
}: {
  node: GraphNode;
  provenance: MemoryWithAncestors;
  onSelect: (node: GraphNode) => void;
}) {
  const t = useTranslations("graph");
  const memory = node.type === "MemorableKnowledge";
  return (
    <Stack gap={8}>
      <span className="text-13 font-medium text-meta">
        {t("node.provenance")}
      </span>
      <Hint>{memory ? t("node.level1_memory") : t("node.level1_excerpt")}</Hint>
      {provenance.level1.length > 0 ? (
        <NodeList nodes={provenance.level1} onSelect={onSelect} />
      ) : (
        <Hint>{t("node.none")}</Hint>
      )}
      <Hint>{memory ? t("node.level2_memory") : t("node.level2_excerpt")}</Hint>
      {provenance.level2.length > 0 ? (
        <NodeList nodes={provenance.level2} onSelect={onSelect} />
      ) : (
        <Hint>{t("node.none")}</Hint>
      )}
    </Stack>
  );
}

function MemorySection({
  node,
  onDeleted,
}: {
  node: GraphNode;
  onDeleted: (id: string) => void;
}) {
  const t = useTranslations("graph");
  const tm = useTranslations("memories");
  const format = useKnowledgeFormat();
  const [tab, setTab] = useState<"owners" | "audit">("owners");
  const initial = node.props["acl_owners"];
  const [owners, setOwners] = useState<string[]>(
    Array.isArray(initial) ? (initial as string[]) : [],
  );
  const audit = useResource(() => getMemoryAudit(node.id), [node.id]);
  const items = audit.data?.items ?? [];

  return (
    <Stack>
      <Row justify="between">
        <span className="text-13 font-medium text-meta">
          {t("node.memory")}
        </span>
        <TextLink
          href={`/knowledge/memories/${encodeURIComponent(node.id)}`}
          icon="arrow-right"
        >
          {t("node.open_memory")}
        </TextLink>
      </Row>
      <Segmented
        aria-label={t("node.memory")}
        options={[
          {
            value: "owners" as const,
            label: t("node.owners"),
            count: owners.length,
          },
          { value: "audit" as const, label: t("node.audit") },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === "owners" ? (
        <MemoryOwners
          memoryId={node.id}
          owners={owners}
          onChanged={(next) => {
            setOwners(next);
            void audit.reload();
          }}
        />
      ) : audit.error !== undefined ? (
        <ErrorBlock error={audit.error} onRetry={() => void audit.reload()} />
      ) : items.length === 0 ? (
        <Hint>{audit.loading ? t("node.loading") : t("node.audit_empty")}</Hint>
      ) : (
        <div>
          {items.map((entry) => (
            <ListRow
              key={entry.id}
              title={tm(`audit_action.${entry.action}`)}
              subtitle={`${format.dateTime(entry.createdAt)} · ${entry.actorOmadiaUserId}${entry.reason ? ` · ${entry.reason}` : ""}`}
            />
          ))}
        </div>
      )}
      <ConfirmAction
        level={1}
        tone="down"
        title={t("node.delete_title")}
        confirmLabel={t("node.delete_confirm")}
        onConfirm={() => removeMemory(node.id).then(() => onDeleted(node.id))}
        trigger={({ start }) => (
          <div>
            <Button size={32} variant="danger" onClick={start}>
              {t("node.delete")}
            </Button>
          </div>
        )}
      >
        <Stack>
          <Quote>{clip(String(node.props["summary"] ?? node.id))}</Quote>
          <Prose>{t("node.delete_body")}</Prose>
        </Stack>
      </ConfirmAction>
    </Stack>
  );
}

export type NodeDetailProps = {
  node: GraphNode;
  neighbors: readonly GraphNode[] | undefined;
  loadingNeighbors: boolean;
  provenance: MemoryWithAncestors | null;
  onSelect: (node: GraphNode) => void;
  onExpand: (id: string) => void;
  onClose: () => void;
  onMemoryDeleted: (id: string) => void;
};

export function NodeDetail({
  node,
  neighbors,
  loadingNeighbors,
  provenance,
  onSelect,
  onExpand,
  onClose,
  onMemoryDeleted,
}: NodeDetailProps) {
  const t = useTranslations("graph");
  const props = Object.entries(node.props).filter(
    ([, value]) => value !== null && value !== undefined && value !== "",
  );

  return (
    <Pane
      pad={14}
      title={<Code>{node.type}</Code>}
      actions={
        <IconButton
          icon="x"
          size={26}
          label={t("node.close")}
          onClick={onClose}
        />
      }
    >
      <Stack gap={14}>
        <CopyValue
          value={node.id}
          label={t("node.copy_id")}
          display={clip(node.id, 36)}
        />
        {node.type === "Turn" && <Lifecycle node={node} />}
        <div>
          {props.map(([key, value]) => (
            <div
              key={key}
              className="flex flex-col gap-2 border-b border-b-line py-6"
            >
              <Code size={12} color="meta">
                {key}
              </Code>
              <span className="text-13 leading-[1.45] wrap-anywhere text-text">
                {formatValue(value)}
              </span>
            </div>
          ))}
        </div>
        <div>
          <Button
            size={32}
            loading={loadingNeighbors}
            onClick={() => onExpand(node.id)}
          >
            {t("node.expand")}
          </Button>
        </div>
        {node.type === "MemorableKnowledge" && (
          <MemorySection
            key={node.id}
            node={node}
            onDeleted={onMemoryDeleted}
          />
        )}
        {provenance && (
          <Provenance node={node} provenance={provenance} onSelect={onSelect} />
        )}
        {neighbors && neighbors.length > 0 && (
          <Stack gap={8}>
            <span className="text-13 font-medium text-meta">
              {t("node.neighbors", { count: neighbors.length })}
            </span>
            <NodeList nodes={neighbors} onSelect={onSelect} />
          </Stack>
        )}
        {neighbors && neighbors.length === 0 && (
          <Hint>{t("node.no_neighbors")}</Hint>
        )}
      </Stack>
    </Pane>
  );
}
