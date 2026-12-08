export type WorkflowsTab = "workflows" | "templates" | "roles" | "testbank";

/**
 * The tab `?tab=` opens: templates, or the groups (Conductor roles), where
 * the plugin page's access section links to (ADR 0424). Anything else opens
 * the workflows.
 */
export function workflowsTabOf(raw: string | null): WorkflowsTab {
  return raw === "templates" || raw === "roles" ? raw : "workflows";
}
