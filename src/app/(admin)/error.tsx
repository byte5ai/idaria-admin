"use client";

import { ErrorView } from "@/components/shell/error-view";

/** Keeps the navigation: only this page failed. */
export default function AdminError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return <ErrorView error={error} retry={retry} />;
}
