import { describe, expect, it } from "vitest";

import {
  DIRECT_SENDS_PAGE,
  type DirectSendRecord,
  nextBefore,
  outcomeTone,
} from "./direct-sends";
import { uploadTypesText } from "./turn-uploads";

const row = (
  outcome: DirectSendRecord["outcome"],
  at = "2026-12-08T09:00:00Z",
): DirectSendRecord => ({
  id: at,
  agentSlug: "belegbert",
  channelType: "teams",
  personId: "p-1",
  at,
  dryRun: false,
  outcome,
});

describe("outcomeTone", () => {
  it("warns only for what reached nobody", () => {
    expect(outcomeTone(row("delivered"))).toBe("ok");
    expect(outcomeTone(row("would_deliver"))).toBe("neutral");
    expect(outcomeTone(row("deferred"))).toBe("neutral");
    expect(outcomeTone(row("refused"))).toBe("warn");
    expect(outcomeTone(row("unreachable"))).toBe("warn");
  });
});

describe("nextBefore", () => {
  it("pages on from the oldest row of a full page", () => {
    const sends = Array.from({ length: DIRECT_SENDS_PAGE }, (_, index) =>
      row("delivered", `2026-12-0${String((index % 8) + 1)}T09:00:00Z`),
    );
    expect(nextBefore({ sends, retention_days: 90 })).toBe(sends.at(-1)!.at);
  });

  it("stops after a short page", () => {
    expect(nextBefore({ sends: [row("delivered")], retention_days: 90 })).toBe(
      null,
    );
  });
});

describe("uploadTypesText", () => {
  it("names the types people know and keeps the rest", () => {
    expect(
      uploadTypesText(["application/pdf", "image/jpeg", "image/webp"]),
    ).toBe("PDF, JPEG, image/webp");
  });
});
