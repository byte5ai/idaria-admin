"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Code, EmptyState, Pane, Status, TextLink } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { JsonPatch, ToolSpec } from "@/lib/core/builder-types";

import { useWorkspace } from "../workspace-context";
import { useSaveState, useSortableRows } from "./shared";
import { ToolForm } from "./tool-form";
import { ToolImportModal, ToolTemplateModal } from "./tool-modals";
import { ToolTestPane } from "./tool-test-pane";

function nextToolId(tools: readonly ToolSpec[]): string {
  const taken = new Set(tools.map((tool) => tool.id));
  let n = tools.length + 1;
  while (taken.has(`new_tool_${n}`)) n += 1;
  return `new_tool_${n}`;
}

function ToolRow({
  tool,
  selected,
  over,
  sortable,
  onSelect,
}: {
  tool: ToolSpec;
  selected: boolean;
  over: boolean;
  sortable: ReturnType<ReturnType<typeof useSortableRows>["rowProps"]>;
  onSelect: () => void;
}) {
  const t = useTranslations("builder.editor");
  const { smoke, stuck } = useWorkspace();
  const result = smoke?.results?.find((row) => row.toolId === tool.id);
  const isStuck =
    tool.id.length > 0 &&
    stuck?.slotKey.toLowerCase().includes(tool.id.toLowerCase());
  return (
    <div {...sortable}>
      <button
        type="button"
        aria-current={selected ? "true" : undefined}
        title={tool.description || t("tool.no_description")}
        onClick={onSelect}
        className={cn(
          "flex w-full cursor-pointer items-center justify-between gap-8 border-0 border-b border-b-line px-12 py-10 text-left hover:bg-ink/5",
          selected ? "bg-lit" : "bg-transparent",
          over && "bg-surface",
        )}
      >
        <Code color={selected ? "ink" : "text"} className="min-w-0 truncate">
          {tool.id}
        </Code>
        {isStuck ? (
          <Status tone="warn" size={12}>
            {t("tool.stuck")}
          </Status>
        ) : result ? (
          <Status tone={result.status === "ok" ? "ok" : "down"} size={12}>
            {result.status === "ok" ? t("tool.ok") : t("tool.error")}
          </Status>
        ) : null}
      </button>
    </div>
  );
}

export function ToolsSection() {
  const t = useTranslations("builder.editor");
  const { draft, patchSpec, readOnly } = useWorkspace();
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const tools = draft.spec.tools ?? [];
  const ids = tools.map((tool) => tool.id);
  const save = useSaveState();
  const [dialog, setDialog] = useState<"template" | "import" | null>(null);

  const requested = search.get("tool");
  const selectedIndex = Math.max(requested ? ids.indexOf(requested) : 0, 0);
  const selected = tools[selectedIndex];

  const select = (id: string) => {
    const params = new URLSearchParams(search.toString());
    params.set("tool", id);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  const patch = (patches: JsonPatch[]) => save.track(() => patchSpec(patches));

  const add = (tool: ToolSpec) => {
    void patch([{ op: "add", path: "/tools/-", value: tool }]).then((done) => {
      if (done) select(tool.id);
      return done;
    });
  };

  const move = (from: number, to: number) => {
    const moved = tools[from];
    if (!moved) return;
    void patch([
      { op: "remove", path: `/tools/${from}` },
      { op: "add", path: `/tools/${to}`, value: moved },
    ]);
  };

  const sortable = useSortableRows(tools.length, move, readOnly);

  return (
    <div className="grid grid-cols-[220px_minmax(0,1fr)_260px] items-start gap-16 max-xl:grid-cols-1">
      <Pane flush title={t("tool.title")}>
        {tools.map((tool, index) => (
          <ToolRow
            key={tool.id}
            tool={tool}
            selected={index === selectedIndex}
            over={sortable.over === index && sortable.dragging !== index}
            sortable={sortable.rowProps(index)}
            onSelect={() => select(tool.id)}
          />
        ))}
        <div className="flex flex-wrap gap-14 px-12 py-10">
          <TextLink
            icon="plus"
            disabled={readOnly}
            onClick={() => add({ id: nextToolId(tools), description: "" })}
          >
            {t("tool.new")}
          </TextLink>
          <TextLink disabled={readOnly} onClick={() => setDialog("template")}>
            {t("tool.from_template")}
          </TextLink>
          <TextLink
            icon="upload"
            disabled={readOnly}
            onClick={() => setDialog("import")}
          >
            {t("tool.openapi")}
          </TextLink>
        </div>
      </Pane>
      {selected ? (
        <>
          <ToolForm
            key={selected.id}
            tool={selected}
            index={selectedIndex}
            otherIds={ids.filter((id) => id !== selected.id)}
            status={save.state}
            onPatch={patch}
            onRenamed={select}
            onRemove={() =>
              void patch([{ op: "remove", path: `/tools/${selectedIndex}` }])
            }
          />
          <ToolTestPane key={`test-${selected.id}`} tool={selected} />
        </>
      ) : (
        <EmptyState
          title={t("tool.title")}
          message={t("tool.empty")}
          hint={t("tool.empty_hint")}
        />
      )}
      {dialog === "template" && (
        <ToolTemplateModal
          takenIds={ids}
          onClose={() => setDialog(null)}
          onInsert={add}
        />
      )}
      {dialog === "import" && (
        <ToolImportModal
          takenIds={ids}
          onClose={() => setDialog(null)}
          onImport={patch}
        />
      )}
    </div>
  );
}
