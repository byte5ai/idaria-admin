/**
 * The agent list moved from /agents/orchestrators to /agents/all: the
 * terminology retired "orchestrator" as a product term. Permanent (308), so
 * old bookmarks and links keep working, query strings included.
 */
export const AGENT_LIST_REDIRECTS = [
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
] as const;
