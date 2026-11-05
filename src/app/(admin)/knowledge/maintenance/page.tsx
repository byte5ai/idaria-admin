import { Suspense } from "react";

import { MaintenanceScreen } from "@/features/knowledge/maintenance/maintenance-screen";

export default function MaintenancePage() {
  return (
    <Suspense>
      <MaintenanceScreen />
    </Suspense>
  );
}
