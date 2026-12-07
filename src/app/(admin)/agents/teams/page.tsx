import { redirect } from "next/navigation";

import {
  fetchOperatorCapabilities,
  teamsSignInHref,
} from "@/lib/operator-capabilities";

/** Merged into Anmeldeverfahren; old links keep working (ADR 0398 fallback). */
export default async function TeamsSignInPage() {
  redirect(teamsSignInHref(await fetchOperatorCapabilities()));
}
