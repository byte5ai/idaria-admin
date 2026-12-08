/**
 * The run's chain reads top to bottom: one row per phase, numbers below it,
 * findings first and in color, zero values folded away.
 */
import { NextIntlClientProvider } from "next-intl";
import { act, type ComponentProps, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import globalDe from "../../../messages/de/global.json";
import de from "../../../messages/de/workflows.json";
import globalEn from "../../../messages/en/global.json";
import en from "../../../messages/en/workflows.json";
import { RunChain, RunHeadline, type RunHeadlineProps } from "./run-chain";
import type { ChainRow } from "./run-chain-model";

let root: Root | undefined;
let container: HTMLElement | undefined;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
});

function render(element: React.ReactElement, locale: "de" | "en" = "de") {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  const intl: ComponentProps<typeof NextIntlClientProvider> = {
    locale,
    timeZone: "Europe/Berlin",
    messages:
      locale === "de"
        ? { workflows: de, global: globalDe }
        : { workflows: en, global: globalEn },
    onError: () => undefined,
    children: null,
  };
  act(() => {
    root?.render(createElement(NextIntlClientProvider, intl, element));
  });
  return container;
}

const ROWS: ChainRow[] = [
  {
    id: "read",
    label: "Bestellungen lesen",
    state: "done",
    startedAt: "2026-01-05T08:00:00.000Z",
    durationMs: 1400,
    problems: [],
    groups: [
      {
        stepId: "load",
        shown: [
          {
            key: "broken",
            label: "kaputte Zeilen",
            value: 7,
            tone: "danger",
            alert: "down",
          },
          { key: "open", label: "offen", value: 12, tone: "neutral" },
        ],
        zero: [
          { key: "late", label: "verspätet", value: 0, tone: "neutral" },
          { key: "gone", label: "entfernt", value: 0, tone: "neutral" },
        ],
      },
    ],
  },
  {
    id: "act",
    label: "Benachrichtigen",
    state: "failed",
    problems: [{ stepId: "notify", code: "made_up_code", tone: "down" }],
    groups: [],
  },
  {
    id: "rest",
    label: "Abschließen",
    state: "skipped",
    problems: [],
    groups: [],
  },
];

describe("RunChain", () => {
  it("lists one row per phase, in order, as an ordered list", () => {
    const view = render(createElement(RunChain, { rows: ROWS }));
    const items = [...view.querySelectorAll("ol > li")];
    expect(items).toHaveLength(3);
    expect(items[0]?.textContent).toContain("Bestellungen lesen");
    expect(items[0]?.textContent).toContain("1,4 s");
    expect(items[2]?.textContent).toContain("nicht ausgeführt");
  });

  it("shows findings first and folds zero values behind a toggle", () => {
    const view = render(createElement(RunChain, { rows: ROWS }));
    const first = view.querySelector("ol > li");
    const metrics = [...(first?.querySelectorAll("ul > li") ?? [])].map(
      (li) => li.textContent,
    );
    expect(metrics).toEqual(["7kaputte Zeilen", "12offen"]);
    expect(first?.textContent).not.toContain("verspätet");

    const toggle = first?.querySelector("button[aria-expanded]");
    expect(toggle?.textContent).toBe("+ 2 ohne Treffer");
    expect(toggle?.getAttribute("aria-expanded")).toBe("false");
    act(() => (toggle as HTMLButtonElement).click());
    expect(toggle?.getAttribute("aria-expanded")).toBe("true");
    expect(first?.textContent).toContain("verspätet");
    const controlled = toggle?.getAttribute("aria-controls") ?? "";
    expect(view.querySelector(`[id="${controlled}"]`)).not.toBeNull();
  });

  it("names a failed step's cause in words and marks it for screen readers", () => {
    const view = render(createElement(RunChain, { rows: ROWS }));
    const failed = view.querySelectorAll("ol > li")[1];
    expect(failed?.textContent).toContain("made up code");
    expect(failed?.textContent).toContain("(gescheitert)");
  });

  it("speaks the UI language for its own words", () => {
    const view = render(createElement(RunChain, { rows: ROWS }), "en");
    expect(view.textContent).toContain("+ 2 without hits");
    expect(view.textContent).toContain("not run");
    expect(view.textContent).not.toContain("ohne Treffer");
  });
});

describe("RunHeadline", () => {
  const base: RunHeadlineProps = {
    report: true,
    messageTotal: 8,
    itemTotal: 30,
    alert: null,
    active: false,
  };

  it("says a report run sent nothing and what it would have sent", () => {
    const view = render(createElement(RunHeadline, base));
    expect(view.textContent).toContain("Berichtslauf: nichts gesendet");
    expect(view.textContent).toContain("8 Nachrichten wären gesendet worden");
    expect(view.textContent).toContain("30 Positionen");
    expect(view.textContent).toContain("Keine Auffälligkeiten gemeldet.");
  });

  it("leads with the most important finding and counts the rest", () => {
    const view = render(
      createElement(RunHeadline, {
        ...base,
        report: false,
        delivered: 1,
        alert: {
          top: {
            kind: "number",
            row: "Bestellungen lesen",
            entry: {
              key: "broken",
              label: "kaputte Zeilen",
              value: 7,
              tone: "danger",
              alert: "down",
            },
          },
          more: 2,
        },
      }),
    );
    expect(view.textContent).toContain("Live-Lauf: 1 Nachricht gesendet");
    expect(view.textContent).toContain("7 kaputte Zeilen");
    expect(view.textContent).toContain("in „Bestellungen lesen“");
    expect(view.textContent).toContain("und 2 weitere Auffälligkeiten");
    expect(view.textContent).not.toContain("Keine Auffälligkeiten");
  });

  it("gives no verdict while the run is still going", () => {
    const view = render(createElement(RunHeadline, { ...base, active: true }));
    expect(view.textContent).not.toContain("Keine Auffälligkeiten");
  });
});
