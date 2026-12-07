import type { PluginGrantsView } from "@/lib/core/api";

import {
  showsTlsTrust,
  storedTlsTrustOf,
  type TlsTrustEntry,
  tlsTrustChanged,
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
 *
 * `tls_trust` goes only when it changed. Should nothing else be in the body
 * (a plugin with network hosts only), the complete set goes as before: the
 * kernel refuses a body without any key.
 */
export function grantsPayload(
  view: PluginGrantsView,
  selection: GrantsSelection,
): GrantsPayload {
  const declaredPaths = view.declared.public_paths;
  const hasPaths =
    declaredPaths.length > 0 || view.orphaned_public_paths.length > 0;
  const base: GrantsPayload = {
    ...(selection.sql === undefined ? {} : { sql: selection.sql }),
    ...(hasPaths
      ? {
          public_paths: selection.paths.filter((path) =>
            declaredPaths.includes(path),
          ),
        }
      : {}),
  };
  const sendTls =
    showsTlsTrust(view) &&
    (tlsTrustChanged(storedTlsTrustOf(view), selection.tls) ||
      Object.keys(base).length === 0);
  if (!sendTls) return base;
  return {
    ...base,
    tls_trust: selection.tls.map(({ host, ca_pem }) => ({ host, ca_pem })),
  };
}
