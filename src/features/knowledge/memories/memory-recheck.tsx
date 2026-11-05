"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  ErrorBlock,
  Hint,
  Pane,
  Row,
  Stack,
  Status,
  TextLink,
} from "@/components/ui";
import {
  triggerInconsistencyDetect,
  triggerMergeCandidateDetect,
} from "@/lib/core/api";

import { isServiceMissing } from "../shared/source-failure";

type Outcome = {
  key: "duplicates" | "conflicts";
  found: number;
  scanned: number;
};

/** Re-runs detection for this one memory. Bulk jobs only cover unchecked ones. */
export function MemoryRecheck({ memoryId }: { memoryId: string }) {
  const t = useTranslations("memories");
  const [running, setRunning] = useState<Outcome["key"] | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [error, setError] = useState<unknown>(undefined);

  const run = async (
    key: Outcome["key"],
    job: () => Promise<{ scanned: number; found: number }>,
  ) => {
    setRunning(key);
    setError(undefined);
    setOutcome(null);
    await job()
      .then((result) => {
        setOutcome({ key, ...result });
        return result;
      })
      .catch((cause: unknown) => setError(cause));
    setRunning(null);
  };

  const duplicates = () =>
    triggerMergeCandidateDetect(memoryId).then((res) => ({
      scanned: res.candidatesScanned,
      found: res.mergeCandidatesCreated,
    }));
  const conflicts = () =>
    triggerInconsistencyDetect(memoryId).then((res) => ({
      scanned: res.candidatesScanned,
      found: res.inconsistenciesCreated,
    }));

  return (
    <Pane title={t("title.recheck")} description={t("recheck.description")}>
      <Stack>
        <Row>
          <Button
            size={32}
            loading={running === "duplicates"}
            disabled={running !== null}
            onClick={() => void run("duplicates", duplicates)}
          >
            {t("recheck.duplicates")}
          </Button>
          <Button
            size={32}
            loading={running === "conflicts"}
            disabled={running !== null}
            onClick={() => void run("conflicts", conflicts)}
          >
            {t("recheck.conflicts")}
          </Button>
          <Hint>{t("recheck.cost")}</Hint>
        </Row>
        {outcome && (
          <Row>
            <Status tone="ok">
              {t(`recheck.result_${outcome.key}`, {
                found: outcome.found,
                scanned: outcome.scanned,
              })}
            </Status>
            {outcome.found > 0 && (
              <TextLink href="/knowledge/maintenance" icon="arrow-right">
                {t("recheck.open_maintenance")}
              </TextLink>
            )}
          </Row>
        )}
        {error !== undefined && (
          <ErrorBlock
            error={error}
            what={
              isServiceMissing(error) ? t("recheck.unavailable") : undefined
            }
          />
        )}
      </Stack>
    </Pane>
  );
}
