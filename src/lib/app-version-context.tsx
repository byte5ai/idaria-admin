"use client";

import { createContext, type ReactNode, useContext } from "react";

import { UNKNOWN_VERSION } from "@/lib/core/app-version";

/**
 * `IDARIA_VERSION` is a runtime variable of the server; a client bundle
 * reading `process.env` gets nothing, so a client component that imported
 * `APP_VERSION` rendered another text than the server did (React #418). The
 * admin layout reads it on the server and hands it down here.
 */
const AppVersionContext = createContext<string>(UNKNOWN_VERSION);

export function AppVersionProvider({
  version,
  children,
}: {
  version: string;
  children: ReactNode;
}) {
  return (
    <AppVersionContext.Provider value={version}>
      {children}
    </AppVersionContext.Provider>
  );
}

/** The running build's version, `unknown` for an unstamped build. */
export function useAppVersion(): string {
  return useContext(AppVersionContext);
}
