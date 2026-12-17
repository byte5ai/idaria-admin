"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";

import { Hint, Pane, Stack } from "@/components/ui";
import type { OperatorAgentDto } from "@/lib/core/agents";

import { ChannelsTab } from "./channels-tab";
import type { DetailTab } from "./detail-tabs";
import { FacilitatorEngineTab } from "./facilitator-engine-tab";
import { FacilitatorModerationTab } from "./facilitator-moderation-tab";
import {
  EngineNotice,
  FacilitatorReadiness,
  useFacilitationEngine,
  useFacilitatorTeams,
} from "./facilitator-readiness";
import { IdentityTab } from "./identity-tab";
import { ModelTab } from "./model-tab";

/**
 * #2066 — the page of one facilitator (spec 2043 §2, §7, ADR 0023). It keeps
 * what makes an agent a virtual employee (identity, model, channels) and has
 * no tab for what the kernel refuses; one line says why. The engine is the
 * one grant it holds.
 */
export function FacilitatorBody({
  agent,
  tab,
  tabBar,
  onOpenTab,
  reloadAgent,
}: {
  agent: OperatorAgentDto;
  tab: DetailTab;
  tabBar: ReactNode;
  onOpenTab: (tab: DetailTab) => void;
  reloadAgent: () => Promise<void>;
}) {
  const t = useTranslations("agent_detail");
  const [engineRevision, setEngineRevision] = useState(0);
  const engine = useFacilitationEngine(engineRevision);
  const teams = useFacilitatorTeams(agent.slug);

  return (
    <>
      <Pane title={t("facilitator.kind")} pad={18} gap={10}>
        <Stack gap={10}>
          <FacilitatorReadiness
            agent={agent}
            teams={teams}
            engine={engine}
            onOpenTab={onOpenTab}
          />
          <Hint>{t("facilitator.omitted_note")}</Hint>
        </Stack>
      </Pane>
      <EngineNotice engine={engine} />
      {tabBar}
      {tab === "identity" && <IdentityTab slug={agent.slug} facilitator />}
      {tab === "model" && <ModelTab slug={agent.slug} facilitator />}
      {tab === "teams" && <ChannelsTab slug={agent.slug} standalone />}
      {tab === "engine" && (
        <FacilitatorEngineTab
          agent={agent}
          engine={engine}
          onRepaired={async () => {
            setEngineRevision((current) => current + 1);
            await reloadAgent();
          }}
        />
      )}
      {tab === "moderation" && <FacilitatorModerationTab slug={agent.slug} />}
    </>
  );
}
