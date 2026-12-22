/** Manual edits read like the builder's own entries in the history (#252). */
import { NextIntlClientProvider } from "next-intl";
import { act, type ComponentProps, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import de from "../../../../messages/de/builder.json";
import en from "../../../../messages/en/builder.json";
import { AuditTimeline } from "./audit-timeline";

const EVENTS = [
  { action: "spec_edited", details: { operationCount: 4 } },
  { action: "spec_edited", details: { operationCount: 1 } },
  { action: "slot_edited", details: { slotKey: "toolkit-impl", bytes: 812 } },
  { action: "spec_patched", details: { ops: [{}, {}] } },
  { action: "slot_filled", details: { slotKey: "client-impl", bytes: 90 } },
  { action: "future_action", details: {} },
].map((event, id) => ({ ...event, id, createdAt: Date.now() }));
vi.mock("@/lib/core/api", async (original) => ({
  ...(await original<typeof import("@/lib/core/api")>()),
  listBuilderAudit: vi.fn(async () => ({
    events: EVENTS,
    total: EVENTS.length,
  })),
}));

it.each([
  [
    "en" as const,
    en,
    [
      "Spec edited manually4 operations",
      "Spec edited manually1 operation",
      "Slot edited manuallytoolkit-impl · 812 bytes",
      "Spec changed2 operations",
      "Slot filledclient-impl · 90 bytes",
    ],
  ],
  [
    "de" as const,
    de,
    [
      "Bauplan manuell geändert4 Operationen",
      "Bauplan manuell geändert1 Operation",
      "Slot manuell geänderttoolkit-impl · 812 Bytes",
      "Bauplan geändert2 Operationen",
      "Slot gefülltclient-impl · 90 Bytes",
    ],
  ],
])(
  "names manual edits and their extent in %s",
  async (locale, messages, rows) => {
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement("div");
    const root = createRoot(container);
    const props: ComponentProps<typeof NextIntlClientProvider> = {
      locale,
      messages: { builder: messages },
      timeZone: "Europe/Berlin",
      onError: () => undefined,
      children: null,
    };
    await act(async () =>
      root.render(
        createElement(
          NextIntlClientProvider,
          props,
          createElement(AuditTimeline, { draftId: "d1" }),
        ),
      ),
    );
    for (const row of rows) expect(container.textContent).toContain(row);
    expect(container.textContent).not.toMatch(/spec_edited|slot_edited/);
    // An action this version does not know keeps its raw name.
    expect(container.textContent).toContain("future_action");
    act(() => root.unmount());
  },
);
