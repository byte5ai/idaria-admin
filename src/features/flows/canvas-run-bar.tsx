"use client";

import { useTranslations } from "next-intl";

import { Hint, Row, Select, TextLink } from "@/components/ui";

import { isReportRun, stepResultHeads } from "./run-model";
import { RunStatus, shortRunId } from "./run-status";
import { type CanvasRun, LATEST_RUN, NO_RUN } from "./use-canvas-run";
import { useWhen } from "./when";

/**
 * Which run the canvas shows. The newest by default; „Keinen“ leaves the
 * plain graph for editing.
 */
export function CanvasRunBar({
  canvasRun,
  detailOpen,
  onToggleDetail,
}: {
  canvasRun: CanvasRun;
  detailOpen: boolean;
  onToggleDetail: () => void;
}) {
  const t = useTranslations("workflows");
  const when = useWhen();
  const { runs, choice, result } = canvasRun;
  if (runs.length === 0) {
    return <Hint>{t("canvas.no_runs")}</Hint>;
  }
  const options = [
    { value: LATEST_RUN, label: t("canvas.run_latest") },
    ...runs.slice(0, 20).map((run) => ({
      value: run.id,
      label: `${when(run.startedAt)} · ${t(`run.status_${run.status}`)} · ${shortRunId(run.id)}`,
    })),
    { value: NO_RUN, label: t("canvas.run_none") },
  ];
  return (
    <Row gap={12}>
      <span className="text-13 text-meta">{t("canvas.run_label")}</span>
      <Select
        aria-label={t("canvas.run_label")}
        value={choice}
        onChange={canvasRun.setChoice}
        options={options}
        className="w-280"
      />
      {result && (
        <>
          <RunStatus status={result.run.status} size={12} />
          <Hint>
            {when(result.run.startedAt)}
            {isReportRun(stepResultHeads(result.steps).values())
              ? ` · ${t("canvas.run_report")}`
              : ""}
          </Hint>
          <span className="flex-1" />
          <TextLink
            icon={detailOpen ? "minus" : "chevron-down"}
            onClick={onToggleDetail}
          >
            {t("canvas.run_detail")}
          </TextLink>
        </>
      )}
    </Row>
  );
}
