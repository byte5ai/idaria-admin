"use client";

import { useTranslations } from "next-intl";

import {
  Fact,
  FactGrid,
  Hint,
  Metric,
  ProgressBeam,
  Row,
  Skeleton,
  Stack,
  Status,
  type StatusTone,
  TextLink,
} from "@/components/ui";
import { type BuilderQualityResult, fetchBuilderQuality } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { useWorkspace } from "../workspace-context";
import { Disclosure, errorText, snakeKey } from "./shared";

const DIMENSIONS = [
  "completeness",
  "tokenEfficiency",
  "ruleQuality",
  "specificity",
] as const;

const SWEETSPOT_TONE: Record<BuilderQualityResult["sweetspot"], StatusTone> = {
  under: "warn",
  sweet: "ok",
  over: "warn",
};

const TOKEN_TONE: Record<BuilderQualityResult["tokenHealth"], StatusTone> = {
  ok: "ok",
  warning: "warn",
  critical: "down",
};

export function PersonaQuality() {
  const t = useTranslations("builder.editor");
  const { draft, specRevision } = useWorkspace();
  const quality = useResource(
    () => fetchBuilderQuality(draft.id),
    [draft.id, specRevision],
  );
  const data = quality.data;

  return (
    <Disclosure
      label={
        data
          ? t("quality.title_score", { score: data.score })
          : t("quality.title")
      }
      aside={
        <TextLink
          icon="refresh"
          disabled={quality.loading}
          onClick={() => void quality.reload()}
        >
          {t("button.refresh")}
        </TextLink>
      }
    >
      <Stack>
        {quality.error !== undefined && (
          <span role="alert" className="text-13 text-status-danger">
            {errorText(quality.error)}
          </span>
        )}
        {!data && quality.loading && <Skeleton height={60} />}
        {data && (
          <>
            <Row gap={16}>
              <Metric size={28}>{data.score}</Metric>
              <Status tone={SWEETSPOT_TONE[data.sweetspot]}>
                {t(`quality.sweetspot_${data.sweetspot}`)}
              </Status>
              <Status tone={TOKEN_TONE[data.tokenHealth]}>
                {t(`quality.token_${data.tokenHealth}`)}
              </Status>
            </Row>
            <FactGrid columns={2}>
              {DIMENSIONS.map((key) => (
                <Fact key={key} label={t(`quality.dimension_${snakeKey(key)}`)}>
                  <span className="flex items-center gap-10">
                    <ProgressBeam
                      value={data.dimensions[key]}
                      label={t(`quality.dimension_${snakeKey(key)}`)}
                      className="flex-1"
                    />
                    <span className="text-13 text-meta tabular-nums">
                      {data.dimensions[key]}
                    </span>
                  </span>
                </Fact>
              ))}
            </FactGrid>
            {data.suggestions.map((suggestion) => (
              <Hint key={`${suggestion.code}-${suggestion.message}`}>
                {suggestion.message}
              </Hint>
            ))}
          </>
        )}
      </Stack>
    </Disclosure>
  );
}
