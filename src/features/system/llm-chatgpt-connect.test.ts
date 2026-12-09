import { NextIntlClientProvider } from "next-intl";
import { act, type ComponentProps, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/core/api";

import global from "../../../messages/en/global.json";
import systemLlm from "../../../messages/en/system_llm.json";
import { ChatgptConnectModal } from "./llm-chatgpt-connect";

const api = vi.hoisted(() => ({ start: vi.fn(), poll: vi.fn() }));

vi.mock("@/lib/core/api", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  startProviderOAuth: api.start,
  pollProviderOAuth: api.poll,
}));

const INTL: ComponentProps<typeof NextIntlClientProvider> = {
  locale: "en",
  timeZone: "UTC",
  messages: { global, system_llm: systemLlm },
  children: null,
};

const STORE_HELP = global.error_help.providers.oauth_store_failed;

let root: Root;

async function pollOnce(): Promise<void> {
  await act(async () => {
    root.render(
      createElement(
        NextIntlClientProvider,
        INTL,
        createElement(ChatgptConnectModal, {
          providerId: "chatgpt",
          onClose: () => undefined,
          onConnected: () => undefined,
        }),
      ),
    );
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
  });
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.useFakeTimers();
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal ??= function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function close() {
    this.open = false;
  };
  api.start.mockResolvedValue({
    flowId: "flow-1",
    userCode: "ABCD-1234",
    verificationUri: "https://example.com/device",
    interval: 1,
  });
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("ChatgptConnectModal", () => {
  it("shows the next step when storing the credentials failed", async () => {
    api.poll.mockRejectedValue(
      new ApiError(
        500,
        "POST failed: 500",
        JSON.stringify({ code: "providers.oauth_store_failed" }),
      ),
    );
    await pollOnce();
    expect(document.body.textContent).toContain(systemLlm.oauth.failed);
    expect(document.body.textContent).toContain(STORE_HELP.next);
  });

  it("shows only the failure when the provider refused", async () => {
    api.poll.mockResolvedValue({ status: "error" });
    await pollOnce();
    expect(document.body.textContent).toContain(systemLlm.oauth.failed);
    expect(document.body.textContent).not.toContain(STORE_HELP.next);
  });
});
