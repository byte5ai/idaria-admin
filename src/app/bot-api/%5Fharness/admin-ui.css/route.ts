import { serveHostedPluginStylesheet } from "@/features/plugin-ui/host-stylesheet";

export const dynamic = "force-dynamic";

export function GET(): Promise<Response> {
  return serveHostedPluginStylesheet();
}
