import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import type { ReactNode } from "react";

import { Shell } from "@/components/shell/shell";
import { ChatBubble } from "@/features/workbench/chat-bubble";
import { ChatRuntime } from "@/features/workbench/chat-runtime";
import { AppVersionProvider } from "@/lib/app-version-context";
import { APP_VERSION } from "@/lib/core/app-version";
import { fetchNavEntries } from "@/lib/core/navigation";

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  // Bounded and never throws: without an answer the core navigation stands.
  const entries = await fetchNavEntries(await getLocale());
  return (
    <NextIntlClientProvider>
      <AppVersionProvider version={APP_VERSION}>
        <ChatRuntime>
          <Shell initialEntries={entries}>{children}</Shell>
          <ChatBubble />
        </ChatRuntime>
      </AppVersionProvider>
    </NextIntlClientProvider>
  );
}
