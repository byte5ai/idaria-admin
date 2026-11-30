/** Action ids of MCP tools are `mcp:<serverId>:<toolName>`; tool names may contain colons. */
const PREFIX = "mcp:";

export type McpResolution = {
  serverId: string;
  serverName: string;
  toolName: string;
  actionId: string;
};

export function mcpActionId(serverId: string, toolName: string): string {
  return `${PREFIX}${serverId}:${toolName}`;
}

/** The server an action id points at, or null for any other action. */
export function mcpServerOfAction(actionId: string): string | null {
  if (!actionId.startsWith(PREFIX)) return null;
  const rest = actionId.slice(PREFIX.length);
  const cut = rest.indexOf(":");
  return cut > 0 ? rest.slice(0, cut) : null;
}

/** The tool the builder asked for (last dotted segment of the ref), lower case. */
export function wantedTool(missingRef: string | undefined): string {
  return (missingRef?.split(".").at(-1) ?? missingRef ?? "").toLowerCase();
}

/** The tool that matches the missing ref first, the rest in server order. */
export function sortByWanted<T extends { name: string }>(
  tools: readonly T[],
  wanted: string,
): T[] {
  const hit = (tool: T) => (tool.name.toLowerCase() === wanted ? 1 : 0);
  return [...tools].sort((a, b) => hit(b) - hit(a));
}
