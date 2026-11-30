import { useTranslations } from "next-intl";
import { useCallback } from "react";

/**
 * The label of a plugin kind, from the one catalogue every screen shares
 * (`plugins.kind`). A kind newer than this build shows its raw id instead of
 * a missing-message key.
 */
export function usePluginKindLabel(): (kind: string) => string {
  const t = useTranslations("plugins");
  return useCallback(
    (kind: string) => (t.has(`kind.${kind}`) ? t(`kind.${kind}`) : kind),
    [t],
  );
}
