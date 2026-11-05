"use client";

import { ReactFlowProvider } from "@xyflow/react";
import { useLocale } from "next-intl";
import { useMemo } from "react";

import { type ConductorTemplate, resolveConductorText } from "@/lib/core/api";

import {
  EDGE_DEFAULTS,
  type StepNode,
  WorkflowCanvas,
} from "./designer-canvas";
import { hydrateGraph } from "./graph";

const TOKEN = {
  agents: "agent",
  actions: "action",
  roles: "role",
} as const;

function slotLabel(
  template: ConductorTemplate,
  kind: keyof typeof TOKEN,
  value: string,
  locale: string,
): string {
  const prefix = `slot:${TOKEN[kind]}:`;
  if (!value.startsWith(prefix)) return value;
  const key = value.slice(prefix.length);
  const slot = template.slots[kind]?.find((item) => item.key === key);
  return slot ? resolveConductorText(slot.label, locale) : key;
}

/** Read-only graph of a template, with slot labels instead of placeholders. */
export function TemplatePreview({
  template,
  heightClass = "h-300",
}: {
  template: ConductorTemplate;
  heightClass?: string;
}) {
  const locale = useLocale();
  const flow = useMemo(() => {
    const graph = hydrateGraph(template.graph);
    const nodes = (graph?.steps ?? []).map((step): StepNode => ({
      id: step.id,
      type: "step",
      position: step.position,
      draggable: false,
      data: {
        ...step.data,
        agentId: slotLabel(template, "agents", step.data.agentId, locale),
        actionId: slotLabel(template, "actions", step.data.actionId, locale),
        human: {
          ...step.data.human,
          principalRef: slotLabel(
            template,
            "roles",
            step.data.human.principalRef,
            locale,
          ),
        },
      },
    }));
    const edges = (graph?.edges ?? []).map((edge) => ({
      ...EDGE_DEFAULTS,
      id: edge.id,
      source: edge.source,
      target: edge.target,
      data: { guard: edge.guard },
    }));
    return { nodes, edges };
  }, [locale, template]);

  return (
    <ReactFlowProvider>
      <WorkflowCanvas
        readOnly
        heightClass={heightClass}
        defaultNodes={flow.nodes}
        defaultEdges={flow.edges}
        fitView
        zoomOnDoubleClick={false}
      />
    </ReactFlowProvider>
  );
}
