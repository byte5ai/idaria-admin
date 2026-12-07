import { redirect } from "next/navigation";

import { fetchOperatorCapabilities } from "@/lib/operator-capabilities";

/**
 * Merged into Anmeldeverfahren; old links keep working. Without the Microsoft
 * 365 connector the Teams section is hidden there (ADR 0398), so the link
 * lands on the page itself instead of an anchor that does not exist.
 */
export default async function TeamsSignInPage() {
  const capabilities = await fetchOperatorCapabilities();
  redirect(
    capabilities && !capabilities.teamsProvisioner
      ? "/access/auth"
      : "/access/auth#teams",
  );
}
