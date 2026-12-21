import type { EmbeddingProviderStatus } from "@/lib/core/api";

export function embeddingProblem(
  id: string,
  status:
    | Pick<EmbeddingProviderStatus, "activeProviderId" | "capabilityPublished">
    | null
    | undefined,
) {
  if (!status) return "embedding_unknown";
  if (status.activeProviderId !== id) return "embedding_inactive";
  return status.capabilityPublished ? null : "embedding_disabled";
}
