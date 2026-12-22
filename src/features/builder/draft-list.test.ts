/** The draft list, its rename field and dialogs, and the import of an export. */
import { NextIntlClientProvider } from "next-intl";
import { act, type ComponentProps, createElement } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { Draft, DraftSummary } from "@/lib/core/builder-types";
import { PROXY_MAX_BODY_BYTES } from "@/lib/core/proxy-body-limit";

import builder from "../../../messages/de/builder.json";
import globalDe from "../../../messages/de/global.json";
import pluginsDe from "../../../messages/de/plugins.json";
import builderEn from "../../../messages/en/builder.json";
import {
  button,
  type Call,
  click,
  json,
  mount,
  settle,
  type,
  unmount,
} from "../plugins/plugin-data/test-render";
import { DraftListScreen } from "./draft-list-screen";
import { SettingsModal } from "./settings-modal";
import { useWorkspace } from "./workspace-context";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("./workspace-context", () => ({ useWorkspace: vi.fn() }));

// jsdom has no modal dialogs and no popovers.
const proto = HTMLElement.prototype as {
  showModal?: () => void;
  close?: () => void;
  showPopover?: () => void;
  hidePopover?: () => void;
};
proto.showModal ??= function (this: HTMLElement) {
  this.setAttribute("open", "");
};
proto.close ??= function (this: HTMLElement) {
  this.removeAttribute("open");
};
proto.showPopover ??= () => undefined;
proto.hidePopover ??= () => undefined;

const intl: ComponentProps<typeof NextIntlClientProvider> = {
  locale: "de",
  messages: { builder, global: globalDe, plugins: pluginsDe },
  timeZone: "Europe/Berlin",
  children: null,
};

const summary: DraftSummary = {
  id: "d1",
  name: "Fuhrpark",
  status: "draft",
  codegenModel: "opus",
  updatedAt: 0,
} as DraftSummary;

let calls: Call[] = [];
let answer: (call: Call) => Response = () => json({}, 404);

const open = (scope: "draft" | "deleted" = "draft") =>
  mount(
    createElement(
      NextIntlClientProvider,
      intl,
      createElement(DraftListScreen, { scope }),
    ),
  );

const menuItem = (view: HTMLElement, label: string) =>
  [...view.querySelectorAll<HTMLElement>("[role=menuitem]")].find(
    (item) => item.textContent === label,
  )!;

beforeEach(() => {
  calls = [];
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      const body = init?.body;
      const call: Call = {
        method: init?.method ?? "GET",
        url: String(input),
        body: typeof body === "string" ? JSON.parse(body) : body,
      };
      calls.push(call);
      if (call.method === "GET") return json({ items: [summary] });
      return answer(call);
    }),
  );
});
afterEach(() => {
  unmount();
  push.mockClear();
});

it("creates a draft with a name in the UI language", async () => {
  answer = () => json({ draft: { ...summary, id: "d2" } }, 201);
  const view = await open();
  await click(button(view, builder.button.new_agent));
  expect(calls.find((c) => c.method === "POST")?.body).toEqual({
    name: "Neues Plugin",
  });
  expect(push).toHaveBeenCalledWith("/capabilities/builder/d2");
});

it("says what stays after a permanent deletion, and offers it", async () => {
  const view = await open("deleted");
  expect(view.textContent).not.toContain("Kein endgültiges Löschen");
  await click(menuItem(view, builder.button.purge));
  expect(view.textContent).toContain(builder.purge.body);
  // Independent of the catalogue: what stays, and for whom.
  expect(builder.purge.body).toMatch(/Snapshots.*bleiben erhalten/);
  expect(builder.purge.body).toMatch(/Andere Administratoren/);
  expect(builderEn.purge.body).toMatch(/snapshots.*remain/);
  expect(builderEn.purge.body).toMatch(/Other administrators/);
});

it("keeps the field open and says why an empty name is refused", async () => {
  const view = await open();
  await click(menuItem(view, builder.button.rename));
  const input = () => view.querySelector<HTMLInputElement>("tbody input");

  await type(input()!, "   ");
  await act(async () => input()!.blur());
  expect(view.textContent).toContain(builder.list.name_required);
  expect(input()!.getAttribute("aria-invalid")).toBe("true");
  expect(calls.every((c) => c.method === "GET")).toBe(true);

  await type(input()!, "F");
  expect(view.textContent).not.toContain(builder.list.name_required);

  await type(input()!, "");
  await act(async () => input()!.form!.requestSubmit());
  expect(view.textContent).toContain(builder.list.name_required);
  await act(async () => {
    input()!.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
  });
  expect(input()).toBeNull();
  expect(view.textContent).toContain("Fuhrpark");

  await click(menuItem(view, builder.button.rename));
  expect(input()!.value).toBe("Fuhrpark");
  expect(view.textContent).not.toContain(builder.list.name_required);

  answer = () => json({ draft: summary });
  await type(input()!, "");
  await act(async () => input()!.form!.requestSubmit());
  await type(input()!, " Fuhrpark Süd ");
  await act(async () => input()!.form!.requestSubmit());
  await settle();
  expect(input()).toBeNull();
  // jsdom may blur the disabled field, which saves the same name again.
  const saved = calls.filter((c) => c.method === "PATCH");
  expect(saved).not.toHaveLength(0);
  for (const { body } of saved) expect(body).toEqual({ name: "Fuhrpark Süd" });
});

async function pickAndImport(size = 10) {
  const view = await open();
  await click(button(view, builder.button.import_bundle));
  const file = new File(["x"], "export.zip");
  Object.defineProperty(file, "size", { value: size });
  const input = view.querySelector<HTMLInputElement>("input[type=file]")!;
  Object.defineProperty(input, "files", { value: [file] });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await click(button(view, builder.button.import));
  await settle();
  return view;
}

async function importFile(
  status: number,
  code: string,
  size = 10,
  more: Record<string, unknown> = {},
) {
  answer = () => json({ code, message: "raw", ...more }, status);
  const view = await pickAndImport(size);
  return view.querySelector("[role=alert]")!.textContent;
}
const help = globalDe.error_help;

it.each([
  [400, "bundle.invalid_zip", help.bundle.invalid_zip],
  [400, "bundle.missing_manifest", help.bundle.missing_manifest],
  [400, "bundle.invalid_spec_json", help.bundle.invalid_spec_json],
  [400, "bundle.upload_multipart", help.bundle.upload_multipart],
  [413, "bundle.upload_limit_file_size", help.bundle.upload_limit_file_size],
  [409, "quota.exceeded", help.quota.exceeded],
  [400, "profile_storage.file_too_large", help.profile_storage.file_too_large],
])("explains an import refused with %i %s", async (status, code, copy) => {
  expect(await importFile(status, code)).toBe(copy.what + copy.next);
});

it("names the proxy limit when the file was over it", async () => {
  const text = await importFile(
    400,
    "bundle.upload_multipart",
    PROXY_MAX_BODY_BYTES,
  );
  expect(text).toContain("höchstens 26 MB");
});

it("names the plugin in the export that was refused, and why", async () => {
  const text = await importFile(413, "package.too_large", 10, {
    params: { maxBytes: "15728640" },
    bundle_pin: { id: "@example/fleet", version: "1.2.0" },
  });
  expect(text).toContain("@example/fleet 1.2.0");
  expect(text).toContain("15728640");
  expect(text).not.toContain("26 MB");
});

it("still asks before an import overwrites live content", async () => {
  expect(builder.import.description).toMatch(/Startpaket direkt/);
  answer = () =>
    json(
      { code: "bundle.import_conflict", diverged_assets: ["agent.md"] },
      409,
    );
  const view = await pickAndImport();
  expect(view.textContent).toContain("agent.md");
  expect(button(view, builder.button.import).disabled).toBe(true);
});

it("describes built-in templates in the UI language", async () => {
  vi.mocked(useWorkspace).mockReturnValue({
    draft: { ...summary, previewModel: "opus", spec: {} } as unknown as Draft,
    readOnly: false,
  } as ReturnType<typeof useWorkspace>);
  const view = await mount(
    createElement(
      NextIntlClientProvider,
      intl,
      createElement(SettingsModal, {
        open: true,
        onClose: vi.fn(),
        models: [],
        templates: [
          { id: "integration", description: "English integration" },
          { id: "tool", description: "English tool" },
          { id: "own-template", description: "Own description" },
        ],
        onToggleAutoFix: vi.fn(),
      }),
    ),
  );
  await click(view.querySelector<HTMLElement>("[role=combobox]")!);
  const text = view.textContent;
  expect(text).toContain(builder.settings.template_description.integration);
  expect(text).toContain(builder.settings.template_description.tool);
  expect(text).toContain("Own description");
  expect(text).not.toContain("English");
});
