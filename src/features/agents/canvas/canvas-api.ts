import {
  callJson,
  isFacilitatorAgent,
  type OperatorAgentDto,
} from "@/lib/core/agents";
import {
  type ConsultationGrantDto,
  getAgentConsultation,
} from "@/lib/core/consultation";

import type { McpServerInfo } from "./canvas-model";

/** Every registered MCP server, as far as the canvas shows it. */
export async function listCanvasMcpServers(): Promise<McpServerInfo[]> {
  const { servers } = await callJson<{
    servers?: Array<{
      id?: unknown;
      name?: unknown;
      status?: unknown;
      endpoint?: unknown;
    }>;
  }>("/v1/operator/mcp-servers");
  return (servers ?? []).flatMap((server) =>
    typeof server.id === "string" && typeof server.name === "string"
      ? [
          {
            id: server.id,
            name: server.name,
            status: typeof server.status === "string" ? server.status : "",
            endpoint:
              typeof server.endpoint === "string" ? server.endpoint : null,
          },
        ]
      : [],
  );
}

export type CanvasConsultations = {
  grants: ConsultationGrantDto[];
  /** Agents whose consultation could not be read: their lines are missing. */
  failed: string[];
};

/**
 * The directed consultation grants of every standard agent. One read per
 * agent; each fails alone, so one agent never hides the lines of the others.
 */
export async function loadCanvasConsultations(
  agents: readonly OperatorAgentDto[],
): Promise<CanvasConsultations> {
  const results = await Promise.all(
    agents
      .filter((agent) => !isFacilitatorAgent(agent))
      .map((agent) =>
        getAgentConsultation(agent.slug)
          .then((state) => ({ slug: agent.slug, grants: state.consults }))
          .catch(() => ({ slug: agent.slug, grants: null })),
      ),
  );
  return {
    grants: results.flatMap((result) => result.grants ?? []),
    failed: results
      .filter((result) => result.grants === null)
      .map((result) => result.slug),
  };
}
