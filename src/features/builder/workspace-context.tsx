"use client";

import { createContext, type ReactNode, useContext } from "react";

import type {
  BuildErrorRow,
  CodegenIssueRow,
  Draft,
  JsonPatch,
  RuntimeSmokeReason,
  RuntimeSmokeToolStatus,
  SetupField,
  TemplateSlotDef,
} from "@/lib/core/builder-types";

export type BuildState =
  | { phase: "idle" }
  | { phase: "building"; buildN?: number }
  | { phase: "ok"; buildN: number }
  | {
      phase: "failed";
      buildN?: number;
      reason?: string;
      errorCount: number;
      errors: readonly BuildErrorRow[];
      codegenIssues: readonly CodegenIssueRow[];
    };

export type SmokeToolResult = {
  toolId: string;
  status: RuntimeSmokeToolStatus;
  durationMs: number;
  errorMessage?: string;
};

export type SmokeState = {
  phase: "running" | "ok" | "failed";
  buildN: number;
  reason?: RuntimeSmokeReason;
  activateError?: string;
  results?: readonly SmokeToolResult[];
};

export type AgentStuck = {
  slotKey: string;
  attempts: number;
  lastReason: string;
  lastSummary: string;
  lastErrorCount: number;
};

/** What the workspace shell shares with the chat panes and the editor sections. */
export type WorkspaceApi = {
  draft: Draft;
  /** Archived or deleted: model choice and edits are locked. */
  readOnly: boolean;
  templateSlots: readonly TemplateSlotDef[];
  build: BuildState;
  smoke: SmokeState | null;
  stuck: AgentStuck | null;
  /** Bumped on every spec or slot change, local or from the SSE stream. */
  specRevision: number;
  reloadDraft: () => Promise<void>;
  /** Replaces the local draft with a server response. */
  applyDraft: (next: Draft) => void;
  /** PATCH /spec, then applies the response. Rejects with `ApiError`. */
  patchSpec: (
    patches: JsonPatch[],
    expectedSetupFields?: readonly SetupField[],
  ) => Promise<void>;
  /**
   * Hands text to the builder chat. `prefill` leaves it in the composer for
   * editing, `send` submits right away ("Mit Builder beheben"). Switches to the
   * chat when another pane is showing.
   */
  sendToBuilder: (prompt: string, mode: "prefill" | "send") => void;
};

const WorkspaceContext = createContext<WorkspaceApi | null>(null);

export function WorkspaceProvider({
  value,
  children,
}: {
  value: WorkspaceApi;
  children: ReactNode;
}) {
  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceApi {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("useWorkspace outside WorkspaceProvider");
  return value;
}
