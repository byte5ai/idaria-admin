type DesktopBridge = {
  uiReady?: () => void;
  setUiLocale?: (locale: string) => void;
};

function bridge(): DesktopBridge | undefined {
  return typeof window === "undefined"
    ? undefined
    : (window as unknown as { idaria?: DesktopBridge }).idaria;
}

function call(run: () => void) {
  try {
    run();
  } catch {
    // The desktop shell is optional; the UI must not depend on it.
  }
}

/** The desktop shell waits for this before it shows its own dialogs. */
export function signalDesktopUiReady() {
  const ping = bridge()?.uiReady;
  if (typeof ping === "function") call(() => ping());
}

/** So the shell's own dialogs follow the UI language. */
export function pushDesktopUiLocale(locale: string) {
  const push = bridge()?.setUiLocale;
  if (typeof push === "function") call(() => push(locale));
}
