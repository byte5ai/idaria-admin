/** What of a click decides whether it is an in-app navigation. */
export interface LinkClick {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
}

/** The anchor that was clicked, as the guard reads it. */
export interface LinkTarget {
  href: string;
  target: string | null;
  download: boolean;
}

/**
 * The in-app path a click would navigate to, or `null` when the click leaves
 * the page some other way (new tab, download, other origin) or stays on it
 * (same path and query, a hash jump). Only those navigations throw the open
 * pane's input away without the browser asking.
 */
export function guardedNavigation(
  click: LinkClick,
  link: LinkTarget,
  current: { origin: string; pathname: string; search: string },
): string | null {
  if (click.defaultPrevented || click.button !== 0) return null;
  if (click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) {
    return null;
  }
  if (link.download) return null;
  if (link.target && link.target !== "_self") return null;
  const url = (() => {
    try {
      return new URL(link.href, current.origin);
    } catch {
      return null;
    }
  })();
  if (url === null || url.origin !== current.origin) return null;
  if (url.pathname === current.pathname && url.search === current.search) {
    return null;
  }
  return `${url.pathname}${url.search}${url.hash}`;
}
