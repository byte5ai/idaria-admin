"use client";

import { useTranslations } from "next-intl";

import { AgentDot, Button, WizardSteps } from "@/components/ui";

import { useShell } from "./shell-context";
import { useWorkspace } from "./workspace-context";
import {
  nextStep,
  pipelineSteps,
  publishBlock,
  type StageInput,
} from "./workspace-stage";

export function PipelineBar({ onPublish }: { onPublish: () => void }) {
  const t = useTranslations("builder");
  const { draft, readOnly, build, smoke } = useWorkspace();
  const { turn, missingCredentials, missingSlots } = useShell();

  const input: StageInput = {
    draft,
    readOnly,
    build,
    smoke,
    missingSlots,
    missingCredentials,
  };
  const block = publishBlock(input);
  const step = nextStep(input);
  const { key, ...values } = step;
  const blockText = block
    ? t(`publish_block.${block.key}`, "count" in block ? block : {})
    : undefined;

  return (
    <div className="glass grid grid-cols-[minmax(0,1fr)_auto] items-center gap-24 rounded-panel border border-line px-20 py-16 max-lg:grid-cols-1">
      <div className="overflow-x-auto">
        <WizardSteps steps={pipelineSteps(input, t)} />
      </div>
      <div className="flex items-center gap-14 border-l border-l-line pl-24 max-lg:border-l-0 max-lg:pl-0">
        <div className="flex max-w-280 flex-col gap-2">
          <span className="text-12 text-meta">{t("stage.next")}</span>
          {turn.inflight ? (
            <span className="flex items-center gap-8 text-14 leading-[1.45] text-ink">
              <AgentDot size={18} label={t(`turn_status.${turn.status}`)} />
              {t(`turn_status.${turn.status}`)}
            </span>
          ) : (
            <span className="text-14 leading-[1.45] text-ink">
              {t(`next_step.${key}`, values)}
            </span>
          )}
          {blockText && step.key !== "credentials" && (
            <span className="text-12 text-meta">{blockText}</span>
          )}
        </div>
        <Button
          variant="primary"
          disabled={block !== null || turn.inflight}
          title={blockText}
          onClick={onPublish}
        >
          {t("button.publish")}
        </Button>
      </div>
    </div>
  );
}
