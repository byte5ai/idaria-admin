import { UpdateScreen } from "@/features/system/update-screen";

export default function Page() {
  // Fly sets this per machine: only this process knows the web UI's app name.
  const webUiApp = process.env.FLY_APP_NAME?.trim() || undefined;
  return <UpdateScreen webUiApp={webUiApp} />;
}
