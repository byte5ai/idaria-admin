import { redirect } from "next/navigation";

/** Merged into Speicher; old links keep working. */
export default function DangerZonePage() {
  redirect("/system/storage#memory-purge");
}
