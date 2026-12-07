import type { PluginGrantsView } from "@/lib/core/api";

import {
  showsTlsTrust,
  type TlsTrustEntry,
  tlsTrustSelectionOf,
} from "./tls-trust";

/** What the grants pane will write. Starts from what is actually granted. */
export type GrantsSelection = {
  sql?: boolean;
  paths: string[];
  tls: TlsTrustEntry[];
};

export type GrantsPayload = {
  sql?: boolean;
  public_paths?: string[];
  tls_trust?: TlsTrustEntry[];
};

export function grantsSelectionOf(view: PluginGrantsView): GrantsSelection {
  return {
    ...(view.declared.sql ? { sql: view.granted.sql } : {}),
    paths: [...view.granted.public_paths],
    tls: tlsTrustSelectionOf(view),
  };
}

/**
 * The PUT body. A key is sent only when the pane speaks to that grant: an
 * absent key leaves it alone, a present list is the complete set.
 */
export function grantsPayload(
  view: PluginGrantsView,
  selection: GrantsSelection,
): GrantsPayload {
  const declaredPaths = view.declared.public_paths;
  const hasPaths =
    declaredPaths.length > 0 || view.orphaned_public_paths.length > 0;
  return {
    ...(selection.sql === undefined ? {} : { sql: selection.sql }),
    ...(hasPaths
      ? {
          public_paths: selection.paths.filter((path) =>
            declaredPaths.includes(path),
          ),
        }
      : {}),
    ...(showsTlsTrust(view)
      ? {
          tls_trust: selection.tls.map(({ host, ca_pem }) => ({
            host,
            ca_pem,
          })),
        }
      : {}),
  };
}
