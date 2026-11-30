"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  ErrorBlock,
  Hint,
  Pane,
  Row,
  Skeleton,
  Stack,
  Status,
  TextLink,
} from "@/components/ui";
import { type OperatorAgentDto, replaceAgentPlugins } from "@/lib/core/agents";
import { facilitationEnginePluginId } from "@/lib/core/facilitators";

import { engineGrantState, type EngineLoad } from "./facilitator-logic";
import { pluginHref } from "./facilitator-readiness";
import { useAgentErrorText } from "./use-agent-error-text";

/**
 * #2066 — the one grant a facilitator may hold: the facilitation engine. The
 * kernel attaches it; this tab shows the state and repairs a missing or
 * switched-off row.
 */
export function FacilitatorEngineTab({
  agent,
  engine,
  onRepaired,
}: {
  agent: OperatorAgentDto;
  engine: EngineLoad;
  onRepaired: () => Promise<void>;
}) {
  const t = useTranslations("agent_detail");
  const errorText = useAgentErrorText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pluginId =
    engine.phase === "loaded"
      ? facilitationEnginePluginId(engine.status)
      : null;
  const grant = engineGrantState(agent, engine);

  async function repair(id: string) {
    setBusy(true);
    setError(null);
    // The engine is the only grant a facilitator may hold, so the replace-set
    // is exactly that row: it inserts a missing one and re-enables an off one.
    await replaceAgentPlugins(agent.slug, [{ id, enabled: true }])
      .then(() => onRepaired())
      .catch((cause: unknown) => setError(errorText(cause)));
    setBusy(false);
  }

  return (
    <Pane
      title={t("facilitator.engine.title")}
      description={t("facilitator.engine.hint")}
      pad={20}
      gap={16}
    >
      <Stack>
        {engine.phase === "loading" && <Skeleton height={44} />}
        {engine.phase !== "loading" && pluginId === null && (
          <Hint>{t("facilitator.engine.nothing_to_grant")}</Hint>
        )}
        {pluginId !== null && (
          <Row gap={16}>
            <Code size={13}>{pluginId}</Code>
            <TextLink href={pluginHref(pluginId)} icon="arrow-right">
              {t("facilitator.engine.open_plugin")}
            </TextLink>
            <Status tone={grant === "attached" ? "ok" : "warn"}>
              {t(`facilitator.engine.grant.${grant}`)}
            </Status>
          </Row>
        )}
        {pluginId !== null && (grant === "missing" || grant === "disabled") && (
          <Row>
            <Button loading={busy} onClick={() => void repair(pluginId)}>
              {t("facilitator.engine.repair")}
            </Button>
            <Hint>{t("facilitator.engine.repair_hint")}</Hint>
          </Row>
        )}
        {error && <ErrorBlock what={error} />}
      </Stack>
    </Pane>
  );
}
