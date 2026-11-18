"use client";

import "./globals.css";

import { useEffect } from "react";

import { errorReference } from "@/components/shell/error-reference";

// The provider that would translate this text may be what failed, so this
// file is the one place with fixed text, in both languages.
export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const reference = errorReference(error);

  useEffect(() => {
    // eslint-disable-next-line no-console
    console.error(`global error boundary caught ${reference}:`, error);
  }, [error, reference]);

  return (
    <html lang="de">
      <body>
        <title>idaria Admin</title>
        <div className="flex min-h-dvh flex-col gap-14 bg-ground p-48">
          <div className="mt-140 flex max-w-420 flex-col gap-14">
            <span className="inline-flex items-center gap-7 text-14 font-medium whitespace-nowrap text-status-danger">
              <span
                aria-hidden="true"
                className="box-content inline-block h-6 w-6 shrink-0 rounded-pill bg-status-danger"
              />
              Fehler · Error
            </span>
            <h1 className="m-0 text-32 leading-[1.2] font-light tracking-[-0.5px] text-ink">
              Die Oberfläche konnte nicht geladen werden.
            </h1>
            <p className="m-0 text-15 leading-[1.5] text-text">
              The interface failed to load. Lade neu; wenn es wieder passiert,
              nenn dem Support die Referenz. Reload; if it happens again, give
              support the reference.
            </p>
            <div>
              <button
                type="button"
                onClick={() => retry()}
                className="inline-flex h-40 cursor-pointer items-center justify-center gap-8 rounded-control border border-ink bg-primary px-16 py-0 text-14 font-medium whitespace-nowrap text-on-primary"
              >
                Neu laden · Reload
              </button>
            </div>
            <span className="text-13 text-meta">
              Fehlerreferenz · Reference{" "}
              <code className="bg-transparent font-mono text-13 text-ink">
                {reference}
              </code>
            </span>
          </div>
        </div>
      </body>
    </html>
  );
}
