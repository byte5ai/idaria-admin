import { Suspense } from "react";

import { WorkflowsScreen } from "@/features/flows/workflows-screen";

export default function WorkflowsPage() {
  return (
    <Suspense>
      <WorkflowsScreen />
    </Suspense>
  );
}
