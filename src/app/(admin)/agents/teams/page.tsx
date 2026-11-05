import { redirect } from "next/navigation";

/** Merged into Anmeldeverfahren; old links keep working. */
export default function TeamsSignInPage() {
  redirect("/access/auth#teams");
}
