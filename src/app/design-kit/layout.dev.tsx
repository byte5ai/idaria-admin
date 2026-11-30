import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";

import messages from "../../../messages/de/global.json";

/** The boards are German, whatever the browser asks for. */
export default function DesignKitLayout({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider locale="de" messages={{ global: messages }}>
      {children}
    </NextIntlClientProvider>
  );
}
