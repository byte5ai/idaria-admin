import { useTranslations } from "next-intl";
import { useCallback } from "react";

import type { Program } from "../create/create-logic";

/** Everyday name and sentence of a capability, where there is one. */
export function useCapabilityText() {
  const t = useTranslations("agent_create");
  return useCallback(
    (program: Pick<Program, "name" | "textKey">) => ({
      name: program.textKey
        ? t(`program.${program.textKey}_name`)
        : program.name,
      description: program.textKey
        ? t(`program.${program.textKey}_description`)
        : null,
    }),
    [t],
  );
}

export const isBuiltIn = (id: string) => id.startsWith("kernel:");
