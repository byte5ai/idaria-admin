import { NextIntlClientProvider } from "next-intl";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import global from "../../../messages/de/global.json";
import skills from "../../../messages/de/skills.json";
import { SkillCreateModal } from "./skill-create-modal";

// jsdom does not implement modal dialogs.
HTMLDialogElement.prototype.showModal ??= function () {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function () {
  this.open = false;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

it("keeps the draft and blocks only the slug rejected by the server", async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(
        Response.json(
          { error: "skill_slug_taken", slug: "reise" },
          { status: 409 },
        ),
      )
      .mockResolvedValueOnce(Response.json({ id: "created" })),
  );
  const intl = { locale: "de", messages: { global, skills }, children: null };
  const onCreated = vi.fn();
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        createElement(
          NextIntlClientProvider,
          intl,
          createElement(SkillCreateModal, {
            takenSlugs: [],
            onCreated,
            onClose: vi.fn(),
          }),
        ),
      ),
    );
    const [name, slug] = host.querySelectorAll("input");
    const submit = [...host.querySelectorAll("button")].find(
      (button) => button.textContent === skills.button.create_confirm,
    )!;
    const type = (input: HTMLInputElement, value: string) => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    };
    act(() => type(name!, "Reise"));
    await act(async () => submit.click());
    expect(onCreated).not.toHaveBeenCalled();
    expect(host.textContent).toContain(skills.create.slug_taken);
    expect(submit.disabled).toBe(true);
    expect(name!.value).toBe("Reise");
    act(() => type(slug!, "reise-bahn"));
    expect(host.textContent).not.toContain(skills.create.slug_taken);
    await act(async () => submit.click());
    expect(onCreated).toHaveBeenCalledWith("created");
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});
