import { Suspense } from "react";

import { DatasetsScreen } from "@/features/knowledge/datasets/datasets-screen";

export default function DatasetsPage() {
  return (
    <Suspense>
      <DatasetsScreen />
    </Suspense>
  );
}
