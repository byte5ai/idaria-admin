import { describe, expect, it } from "vitest";

import { providerAdminLink } from "./provider-admin-link";

/** #1814 — the blocked-install box links to the page of THIS capability. */
describe("providerAdminLink", () => {
  it("sends an embedding collision to the embedding provider page", () => {
    expect(providerAdminLink("embeddingClient@1")).toEqual({
      href: "/system/embeddings",
      ctaKey: "alreadyProvidedCtaEmbedding",
    });
  });

  it("sends a transcription collision to the transcription provider page", () => {
    expect(providerAdminLink("transcription@1").href).toBe(
      "/system/transcription",
    );
  });

  it("keeps the LLM providers page for every other capability", () => {
    expect(providerAdminLink("llmProvider@1")).toEqual({
      href: "/system/llm",
      ctaKey: "alreadyProvidedCta",
    });
  });
});
