import { NextIntlClientProvider } from "next-intl";
import { act, type ComponentProps, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { deleteSkill, getSkill } from "@/lib/core/agent-builder";

import global from "../../../messages/en/global.json";
import skills from "../../../messages/en/skills.json";
import { SkillDetail } from "./skill-detail";

vi.mock("@/lib/core/agent-builder", () => ({
  getSkill: vi.fn(),
  listSkillResources: async () => [],
  deleteSkill: vi.fn(async () => undefined),
}));
vi.mock("./skill-editor", () => ({ SkillEditor: () => null }));
vi.mock("./skill-contracts", () => ({ SkillContracts: () => null }));
vi.mock("./skill-verdict-pane", () => ({ SkillVerdictPane: () => null }));

let root: Root;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  HTMLDialogElement.prototype.showModal ??= function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function () {
    this.removeAttribute("open");
  };
  root = createRoot(document.body.appendChild(document.createElement("div")));
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

async function show(helpers: number, modes: number) {
  const skill = {
    id: "1",
    slug: "check",
    name: "Check",
    body: "Check",
    description: null,
    source: "db" as const,
  };
  vi.mocked(getSkill).mockResolvedValue({
    ...skill,
    usedByCount: helpers,
    usedByAgentsCount: modes,
  });
  const provider: ComponentProps<typeof NextIntlClientProvider> = {
    locale: "en",
    messages: { skills, global },
    children: null,
  };
  await act(async () =>
    root.render(
      createElement(
        NextIntlClientProvider,
        provider,
        createElement(SkillDetail, {
          skill,
          onSelect: vi.fn(),
          onDeleted: vi.fn(),
          onChanged: vi.fn(),
          onVerdict: vi.fn(),
          onAcknowledged: vi.fn(),
        }),
      ),
    ),
  );
}

async function startDelete() {
  const button = [...document.querySelectorAll("button")].find(
    (b) => b.textContent === "Delete" && !b.closest("dialog"),
  );
  await act(async () => button!.click());
  expect(deleteSkill).not.toHaveBeenCalled();
  return document.querySelector("dialog[open]")!;
}

it("asks before deleting an unused skill without requiring a checkbox", async () => {
  await show(0, 0);
  const dialog = await startDelete();
  expect(dialog.textContent).toContain("This skill is not in use");
  expect(dialog.querySelector("input")).toBeNull();
});

it.each([
  [0, 1, "Used as a working mode by 1 agent"],
  [1, 0, "Used by 1 helper"],
  [2, 1, "Used by 2 helpers · Used as a working mode by 1 agent"],
] as const)(
  "shows %i helpers and %i working modes consistently",
  async (helpers, modes, description) => {
    await show(helpers, modes);
    expect(document.body.textContent).toContain(description);
    expect(document.body.textContent).not.toMatch(/used by [03] agents/i);
    const dialog = await startDelete();
    expect(dialog.textContent).toContain(description);
    expect(dialog.querySelector('input[type="checkbox"]')).not.toBeNull();
  },
);
