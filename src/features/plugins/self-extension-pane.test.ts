/**
 * #266 and #267: the pane follows the proposal's status, also after an action
 * the kernel refused.
 */
import { act, createElement } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { SelfExtensionProposalView } from "@/lib/core/api";

import globalDe from "../../../messages/de/global.json";
import plugins from "../../../messages/de/plugins.json";
import {
  button,
  type Call,
  click,
  installKernel,
  json,
  mount,
  settle,
  type,
  unmount,
} from "./plugin-data/test-render";
import { SelfExtensionPane } from "./self-extension-pane";

// jsdom has no modal dialogs.
const dialogProto = HTMLElement.prototype as {
  showModal?: () => void;
  close?: () => void;
};
dialogProto.showModal ??= function (this: HTMLDialogElement) {
  this.setAttribute("open", "");
};
dialogProto.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute("open");
};

const text = plugins.self;
const proposal = (
  status: SelfExtensionProposalView["status"],
  more: Partial<SelfExtensionProposalView> = {},
): SelfExtensionProposalView => ({
  id: "p1",
  pluginId: "@example/km",
  status,
  decision: "needs_approval",
  rationale: `Grund ${status}`,
  patchCount: 1,
  escalations: [],
  submittedBy: "a@example.com",
  createdAt: 0,
  kind: "spec",
  ...more,
});

let proposals: SelfExtensionProposalView[] = [];
let listDown = false;
let answer: (call: Call) => Response = () => json({}, 404);
const onChanged = vi.fn();

async function open() {
  const calls = installKernel((call) => {
    if (call.method !== "GET") return answer(call);
    if (listDown) return json({}, 500);
    return call.url.includes("/templates")
      ? json({ ok: true, templates: [] })
      : json({ ok: true, proposals });
  });
  const view = await mount(
    createElement(SelfExtensionPane, { pluginId: "@example/km", onChanged }),
  );
  return { view, calls };
}

const count = (view: HTMLElement, part: string) =>
  (view.textContent ?? "").split(part).length - 1;

beforeEach(() => vi.stubGlobal("matchMedia", () => ({ matches: true })));
afterEach(() => {
  unmount();
  onChanged.mockClear();
  listDown = false;
});

it("asks for an approval only while a proposal is pending", async () => {
  proposals = [
    proposal("pending"),
    proposal("approved", { id: "p2" }),
    proposal("denied", { id: "p3", denialReason: "Keine Buchungen" }),
    proposal("installed", { id: "p4" }),
  ];
  const { view } = await open();
  expect(count(view, text.decision_needs_approval)).toBe(1);
  expect(view.textContent).toContain("1 Vorschlag wartet auf dich");
  expect(view.textContent).toContain("Abgelehnt: Keine Buchungen");
  button(view, text.install);
});

it("counts all proposals once none waits for a decision", async () => {
  proposals = [proposal("approved"), proposal("denied", { id: "p2" })];
  const { view } = await open();
  expect(view.textContent).toContain("2 Vorschläge");
  expect(view.textContent).not.toContain("auf dich");
  expect(count(view, text.decision_needs_approval)).toBe(0);
});

it("keeps the verdict of an automatically rejected proposal", async () => {
  proposals = [
    proposal("denied", {
      decision: "denied_escalation",
      escalations: [{ dimension: "network", item: "example.com", reason: "" }],
    }),
  ];
  const { view } = await open();
  expect(view.textContent).toContain(text.decision_denied_escalation);
  expect(view.textContent).toContain("network: example.com");
});

it("shows the stored reason of a failed installation at once", async () => {
  proposals = [proposal("approved")];
  const { view } = await open();
  answer = () => {
    proposals = [
      proposal("install_failed", {
        installFailureReason: "package.duplicate_version: 0.1.1",
      }),
    ];
    return json({ ok: false, code: "package.duplicate_version" }, 422);
  };
  await click(button(view, text.install));
  expect(view.textContent).toContain(
    "Installation fehlgeschlagen: package.duplicate_version: 0.1.1",
  );
  expect(view.querySelector('[role="alert"]')).toBeNull();
  expect(() => button(view, text.install)).toThrow();
  // The package may have been replaced before the installation failed.
  expect(onChanged).toHaveBeenCalledTimes(1);
});

it("keeps the error of an installation that left the proposal approved", async () => {
  proposals = [proposal("approved")];
  const { view } = await open();
  answer = () => json({ message: "down" }, 503);
  await click(button(view, text.install));
  expect(view.querySelector('[role="alert"]')?.textContent).toContain("503");
  button(view, text.install);
});

it("keeps the error of one proposal while another one is approved", async () => {
  proposals = [proposal("approved"), proposal("pending", { id: "p2" })];
  const { view } = await open();
  answer = (call) => {
    if (call.url.includes("/install")) return json({ message: "down" }, 503);
    proposals = [proposal("approved"), proposal("approved", { id: "p2" })];
    return json({ ok: true, proposal: proposals[1] });
  };
  await click(button(view, text.install));
  await click(button(view, text.approve));
  expect(() => button(view, text.approve)).toThrow();
  expect(view.querySelector('[role="alert"]')?.textContent).toContain("503");
});

it("explains a decision another administrator made first", async () => {
  proposals = [proposal("pending")];
  const { view } = await open();
  answer = () => {
    proposals = [proposal("denied", { denialReason: "Zu teuer" })];
    return json({ code: "self_ext.illegal_transition" }, 409);
  };
  await click(button(view, text.approve));
  expect(view.textContent).toContain(
    globalDe.error_help.self_ext.illegal_transition.what,
  );
  expect(view.textContent).toContain("Abgelehnt: Zu teuer");
  expect(() => button(view, text.approve)).toThrow();
});

it("sends the reason of a denial and shows the denied proposal", async () => {
  proposals = [proposal("pending")];
  const { view, calls } = await open();
  answer = () => {
    proposals = [proposal("denied", { denialReason: "Zu teuer" })];
    return json({ ok: true, proposal: proposals[0] });
  };
  await click(button(view, text.deny));
  await type(view.querySelector("input")!, "Zu teuer");
  await click(button(view, text.confirm_deny));
  expect(calls.find((c) => c.method === "POST")?.body).toEqual({
    reason: "Zu teuer",
  });
  expect(view.textContent).toContain("Abgelehnt: Zu teuer");
  expect(view.querySelector('[role="alert"]')).toBeNull();
});

it("shows an installation another administrator finished first", async () => {
  proposals = [proposal("approved")];
  const { view } = await open();
  answer = () => {
    proposals = [proposal("installed")];
    return json({ ok: false, stage: "precondition", message: "raw" }, 409);
  };
  await click(button(view, text.install));
  expect(view.textContent).toContain(text.status_installed);
  expect(view.querySelector('[role="alert"]')).toBeNull();
  expect(onChanged).toHaveBeenCalledTimes(1);
});

it("explains a proposal a server restart dropped", async () => {
  proposals = [proposal("pending")];
  const { view } = await open();
  answer = () => {
    proposals = [];
    return json({ code: "self_ext.not_found" }, 404);
  };
  await click(button(view, text.approve));
  expect(view.textContent).toContain(text.empty);
  expect(view.querySelector('[role="alert"]')?.textContent).toBe(
    text.lost + text.lost_next,
  );
});

it("says when the proposals could not be read again", async () => {
  proposals = [proposal("approved")];
  const { view } = await open();
  answer = () => {
    proposals = [
      proposal("install_failed", { installFailureReason: "no space" }),
    ];
    listDown = true;
    return json({ ok: false }, 422);
  };
  await click(button(view, text.install));
  expect(view.textContent).toContain(text.load_failed);
  expect(button(view, text.install).disabled).toBe(true);
  listDown = false;
  await click(button(view, globalDe.button.retry));
  expect(view.textContent).toContain("Installation fehlgeschlagen: no space");
  expect(view.querySelector('[role="alert"]')).toBeNull();
});

async function propose(patches: string) {
  const { view, calls } = await open();
  const link = [...view.querySelectorAll<HTMLElement>("a, button")].find((e) =>
    e.textContent?.includes(text.propose_spec),
  )!;
  await click(link);
  const dialog = document.querySelector<HTMLElement>("dialog")!;
  await type(dialog.querySelector("input")!, "Kilometersatz");
  const area = dialog.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value",
    )?.set?.call(area, patches);
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click(button(dialog, text.propose));
  await settle();
  return { dialog, sent: calls.filter((c) => c.method === "POST") };
}

it("asks for a patch operation instead of sending an empty list", async () => {
  proposals = [];
  const { dialog, sent } = await propose("[]");
  expect(dialog.textContent).toContain(text.no_patches);
  expect(sent).toEqual([]);
});

it("explains a proposal the server finds invalid", async () => {
  proposals = [];
  answer = () => json({ code: "self_ext.invalid_proposal" }, 400);
  const { dialog, sent } = await propose('[{"op":"move"}]');
  expect(sent).toHaveLength(1);
  expect(dialog.textContent).toContain(
    globalDe.error_help.self_ext.invalid_proposal.what,
  );
});
