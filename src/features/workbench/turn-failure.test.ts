import { describe, expect, it } from "vitest";

import de from "../../../messages/de/workbench.json";
import en from "../../../messages/en/workbench.json";
import {
  resolveRawFailure,
  resolveStreamFailure,
  turnFailureStage,
} from "./turn-failure";

/** A translator over the real catalogue, as next-intl resolves dotted keys. */
function translator(messages: unknown): (key: string) => string {
  return (key) => {
    const value = key
      .split(".")
      .reduce<unknown>(
        (node, part) =>
          node && typeof node === "object"
            ? (node as Record<string, unknown>)[part]
            : undefined,
        messages,
      );
    if (typeof value !== "string") throw new Error(`missing key ${key}`);
    return value;
  };
}

const t = translator(de);

/**
 * Core ADR 0404: a failed turn's stream `error` carries `stage` and
 * `correlationId`, and its `message` is the core's own sentence with the
 * reference. The chat shows its own text per stage and the reference once.
 */
describe("resolveStreamFailure", () => {
  const kernelEvent = {
    type: "error",
    stage: "model",
    correlationId: "0b5c-ref",
    message:
      "Deine Anfrage ist fehlgeschlagen. Es wurde keine Aktion abgeschlossen. Das KI-Modell war nicht erreichbar oder hat nicht geantwortet. Referenz: 0b5c-ref",
  };

  it("shows the UI text for the stage, never the core message with its reference", () => {
    const failure = resolveStreamFailure(kernelEvent, t);
    expect(failure.text).toBe(de.error.turn_failed.model);
    expect(failure.text).not.toContain("0b5c-ref");
    expect(failure.kind).toBe("generic");
  });

  it.each(["model", "limit", "internal"] as const)(
    "has a text for stage %s in both languages",
    (stage) => {
      const event = { message: "x", stage };
      expect(resolveStreamFailure(event, t).text).toBe(
        de.error.turn_failed[stage],
      );
      expect(resolveStreamFailure(event, translator(en)).text).toBe(
        en.error.turn_failed[stage],
      );
    },
  );

  it("never claims a provider hint for a staged failure, even if the message looks like one", () => {
    const failure = resolveStreamFailure(
      {
        message: "401 authentication_error: invalid x-api-key",
        stage: "model",
      },
      t,
    );
    expect(failure.kind).toBe("generic");
    expect(failure.text).toBe(de.error.turn_failed.model);
  });

  it("reads an unknown stage as internal", () => {
    expect(resolveStreamFailure({ message: "x", stage: "quota" }, t).text).toBe(
      de.error.turn_failed.internal,
    );
  });

  it("keeps the old classification for an event without a stage (older core)", () => {
    const failure = resolveStreamFailure(
      { message: "429 rate_limit_error: slow down" },
      t,
    );
    expect(failure.kind).toBe("rate_limit");
    expect(failure.text).toBe(de.error.provider_rate_limit);
  });

  it("shows a fixed routing notice without a stage as it is", () => {
    const message =
      "the addressed agent is not available for this conversation";
    expect(resolveStreamFailure({ message }, t)).toEqual({
      text: message,
      kind: "generic",
    });
  });
});

describe("turnFailureStage", () => {
  it("is undefined without a string stage", () => {
    expect(turnFailureStage({ type: "error" })).toBeUndefined();
    expect(turnFailureStage({ stage: 3 })).toBeUndefined();
    expect(turnFailureStage(null)).toBeUndefined();
  });
});

describe("resolveRawFailure", () => {
  it("classifies a transport error by its text", () => {
    expect(resolveRawFailure("529 overloaded_error", t)).toEqual({
      text: de.error.provider_overloaded,
      kind: "overloaded",
    });
  });
});
