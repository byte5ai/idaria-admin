/** Why the knowledge graph is not there: the deployment, a flag or the account. */
import { NextIntlClientProvider } from "next-intl";
import { type ComponentProps, createElement } from "react";
import { afterEach, expect, it, vi } from "vitest";

import globalDe from "../../../../messages/de/global.json";
import graph from "../../../../messages/de/graph.json";
import knowledge from "../../../../messages/de/knowledge.json";
import {
  installKernel,
  json,
  mount,
  unmount,
} from "../../plugins/plugin-data/test-render";
import { GraphScreen } from "./graph-screen";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
const intl: ComponentProps<typeof NextIntlClientProvider> = {
  locale: "de",
  messages: { global: globalDe, graph, knowledge },
  timeZone: "Europe/Berlin",
  children: null,
};

// jsdom has no canvas.
vi.mock("./graph-canvas", () => ({ GraphCanvas: () => null }));
afterEach(unmount);

const reasons = [
  graph.error.dev_loopback_only,
  knowledge.session.forbidden,
  graph.error.dev_endpoints,
];

async function open(answer: (url: string) => Response) {
  installKernel((call) => answer(call.url));
  return mount(
    createElement(NextIntlClientProvider, intl, createElement(GraphScreen)),
  );
}

it.each([
  [403, "dev.loopback_only", graph.error.dev_loopback_only],
  [403, "forbidden", knowledge.session.forbidden],
  [404, undefined, graph.error.dev_endpoints],
])("explains %i %s", async (status, code, expected) => {
  const view = await open(() => json({ code, message: "raw" }, status));
  for (const text of reasons)
    expect(view.textContent?.includes(text), text).toBe(text === expected);
});

it("explains it also when only the sessions are refused", async () => {
  const view = await open((url) =>
    url.endsWith("/stats")
      ? json({ nodes: 1, edges: 0, byNodeType: {}, byEdgeType: {} })
      : json({ code: "dev.loopback_only", message: "raw" }, 403),
  );
  expect(view.textContent).toContain(graph.error.dev_loopback_only);
});
