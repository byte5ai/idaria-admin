import { useEffect } from "react";

/**
 * Scrolls to the URL's `#anchor` once the content above it has loaded. The
 * browser's own jump comes too early on pages that fill in after the render.
 */
export function useHashScroll(ready: boolean) {
  useEffect(() => {
    if (!ready || !window.location.hash) return;
    document
      .getElementById(decodeURIComponent(window.location.hash.slice(1)))
      ?.scrollIntoView({ block: "start" });
  }, [ready]);
}
