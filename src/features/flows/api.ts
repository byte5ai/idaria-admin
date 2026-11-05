import {
  ApiError,
  type ConductorAwait,
  listPendingAwaits,
} from "@/lib/core/api";

/** The server sends these two as well; the core type predates them. */
export type FlowAwait = ConductorAwait & {
  unreachable?: boolean;
  createdAt?: string;
};

export async function listFlowAwaits(): Promise<FlowAwait[]> {
  return listPendingAwaits().then((result) => result.awaits as FlowAwait[]);
}

/** `POST /:slug/status` answers 204, which the core helpers cannot read. */
export async function setWorkflowStatus(
  slug: string,
  status: "enabled" | "disabled",
): Promise<void> {
  const path = `/v1/operator/conductors/${encodeURIComponent(slug)}/status`;
  const res = await fetch(`/bot-api${path}`, {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({ status }),
    cache: "no-store",
    credentials: "include",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new ApiError(res.status, `POST ${path} failed: ${res.status}`, text);
  }
}

export function apiCode(error: unknown): string | null {
  return error instanceof ApiError ? error.code : null;
}

/** The JSON error body, for `errors`, `missing` and similar lists. */
export function errorBody(error: unknown): Record<string, unknown> {
  if (!(error instanceof ApiError)) return {};
  const parsed = safeJson(error.body);
  return typeof parsed === "object" && parsed !== null
    ? (parsed as Record<string, unknown>)
    : {};
}

export function safeJson(text: string): unknown {
  // JSON.parse has no promise form; a parse failure is an expected input here.
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

export type CodedMessage = { code: string; message: string };

export function codedErrors(error: unknown): CodedMessage[] {
  const list = errorBody(error)["errors"];
  if (!Array.isArray(list)) return [];
  return list.map((entry) => {
    const item = entry as Partial<CodedMessage>;
    return { code: item.code ?? "", message: item.message ?? "" };
  });
}
