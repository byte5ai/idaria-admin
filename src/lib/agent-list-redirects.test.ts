import { existsSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { AGENT_LIST_REDIRECTS } from "./agent-list-redirects";

const AGENTS_ROUTES = path.join(process.cwd(), "src/app/(admin)/agents");

describe("agent list redirects", () => {
  it("send the old list and every page below it to /agents/all, permanently", () => {
    expect(AGENT_LIST_REDIRECTS).toEqual([
      {
        source: "/agents/orchestrators",
        destination: "/agents/all",
        permanent: true,
      },
      {
        source: "/agents/orchestrators/:path*",
        destination: "/agents/all/:path*",
        permanent: true,
      },
    ]);
  });

  it("point at routes that exist, and the old route is gone", () => {
    expect(existsSync(path.join(AGENTS_ROUTES, "all/page.tsx"))).toBe(true);
    expect(existsSync(path.join(AGENTS_ROUTES, "all/[slug]/page.tsx"))).toBe(
      true,
    );
    expect(existsSync(path.join(AGENTS_ROUTES, "orchestrators"))).toBe(false);
  });
});
