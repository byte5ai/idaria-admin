"use client";

import { useTranslations } from "next-intl";

import { ConfirmAction, Menu } from "@/components/ui";
import {
  type AgentChangeResult,
  drainAgentSessions,
  killAgentSessions,
  type OperatorAgentDto,
} from "@/lib/core/agents";

export function RowActions({
  agent,
  locked,
  run,
  reload,
  onToggle,
  onDelete,
}: {
  agent: OperatorAgentDto;
  locked: boolean;
  run: (op: () => Promise<unknown>) => Promise<boolean>;
  reload: () => Promise<void>;
  onToggle: (agent: OperatorAgentDto) => Promise<AgentChangeResult>;
  /** Rejects on failure: the dialog keeps the error. */
  onDelete: (agent: OperatorAgentDto) => Promise<AgentChangeResult>;
}) {
  const t = useTranslations("agents");
  const enabled = agent.status === "enabled";

  return (
    <div className="flex min-w-0 items-center justify-start gap-8">
      <ConfirmAction
        level={2}
        tone="down"
        title={t("kill.title", { slug: agent.slug })}
        confirmLabel={t("button.kill")}
        acknowledgeLabel={t("kill.acknowledge")}
        onConfirm={() => killAgentSessions(agent.slug).then(() => reload())}
        trigger={({ start: startKill }) => (
          <ConfirmAction
            level={3}
            tone="down"
            title={t("delete.title", { slug: agent.slug })}
            confirmLabel={t("button.delete")}
            acknowledgeLabel={t("delete.acknowledge")}
            typeValue={agent.slug}
            typeLabel={t("delete.type_label", { slug: agent.slug })}
            onConfirm={() => onDelete(agent)}
            trigger={({ start: startDelete }) => (
              <Menu
                label={t("table.actions", { slug: agent.slug })}
                items={[
                  {
                    label: t("button.open_details"),
                    href: `/agents/all/${encodeURIComponent(agent.slug)}`,
                  },
                  {
                    label: t(enabled ? "button.disable" : "button.enable"),
                    disabled: locked,
                    onSelect: () => void run(() => onToggle(agent)),
                  },
                  {
                    label: t("button.drain"),
                    disabled: locked,
                    onSelect: () =>
                      void run(() => drainAgentSessions(agent.slug)),
                  },
                  {
                    label: t("button.kill"),
                    danger: true,
                    disabled: locked,
                    onSelect: startKill,
                  },
                  {
                    label: t("button.delete"),
                    danger: true,
                    disabled: locked,
                    onSelect: startDelete,
                  },
                ]}
              />
            )}
          >
            {t("delete.body")}
          </ConfirmAction>
        )}
      >
        {t("kill.body")}
      </ConfirmAction>
    </div>
  );
}
