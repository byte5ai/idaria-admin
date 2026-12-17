import { redirect } from "next/navigation";

/** Grouped the installed plugins by a manifest field; the library lists them. */
export default function DomainsRedirect() {
  redirect("/capabilities/plugins");
}
