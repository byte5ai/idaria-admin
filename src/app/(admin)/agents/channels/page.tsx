import { redirect } from "next/navigation";

/** Conversations are assigned on the agent's page; old links land here. */
export default function ChannelRoutingRedirect() {
  redirect("/system/channels");
}
