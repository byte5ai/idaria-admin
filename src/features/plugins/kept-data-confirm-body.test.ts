/** #2650 (ADR 0441) — the kept-data confirmation shows the summary, bounded. */
import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";

import de from "../../../messages/de/plugins.json";
import type { KeptDataSummary } from "./install-kept-data";
import { KeptDataConfirmBody } from "./kept-data-confirm-body";
import { mount, unmount } from "./plugin-data/test-render";

const copy = de.kept_data_confirm;

function render(summary: KeptDataSummary | null) {
  return mount(
    createElement(KeptDataConfirmBody, { pluginName: "Odoo", summary }),
  );
}

afterEach(unmount);

describe("KeptDataConfirmBody", () => {
  it("lists paths with their kind and rows, approximate and unknown", async () => {
    const root = await render({
      memoryTrees: [
        { path: "/memories/p/", kind: "plugin_wide" },
        { path: "/memories/p/", kind: null },
      ],
      kernelTables: [
        { name: "t_est", rows: 40, estimated: true },
        { name: "t_unknown", rows: null, estimated: false },
      ],
      objectFiles: null,
    });
    const text = root.textContent ?? "";
    expect(root.querySelectorAll("li")).toHaveLength(4);
    expect(text).toContain(`/memories/p/ · ${copy.kind.plugin_wide}`);
    expect(text).toContain("t_est · ≈ 40 Zeilen");
    expect(text).toContain(`t_unknown · ${copy.rows_unknown}`);
    expect(text).toContain(copy.files_unknown);
  });

  it("stops a long list after ten entries", async () => {
    const root = await render({
      memoryTrees: Array.from({ length: 12 }, (_, index) => ({
        path: `/m/${index}/`,
        kind: null,
      })),
      kernelTables: [],
      objectFiles: 0,
    });
    expect(root.querySelectorAll("li")).toHaveLength(11);
    expect(root.textContent).toContain("und 2 weitere");
    expect(root.textContent).not.toContain(copy.files_heading);
  });

  it("tells an unreadable summary from an empty one", async () => {
    const unreadable = await render(null);
    expect(unreadable.textContent).toContain(copy.summary_unreadable);
    unmount();
    const empty = await render({
      memoryTrees: [],
      kernelTables: [],
      objectFiles: 0,
    });
    expect(empty.textContent).toContain(copy.summary_empty);
  });
});
