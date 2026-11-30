"use client";

import { useTranslations } from "next-intl";

import {
  Hint,
  Mono,
  Pre,
  Skeleton,
  Stack,
  Status,
  type StatusTone,
  Table,
  TableScroll,
  Td,
  Th,
} from "@/components/ui";
import type { BuilderInstallManifest } from "@/lib/core/builder-types";

import { type ManifestChange, manifestRows } from "./publish-review";

const SKELETON_ROWS = 4;

const CHANGE_TONE: Record<ManifestChange, StatusTone> = {
  added: "ok",
  removed: "down",
  changed: "warn",
};

/** The draft's manifest, against the installed version when there is one. */
export function ManifestReview({
  review,
}: {
  review: BuilderInstallManifest | null;
}) {
  const t = useTranslations("builder");
  if (!review) {
    return (
      <Stack gap={8} aria-label={t("publish.manifest_loading")}>
        {Array.from({ length: SKELETON_ROWS }, (_, index) => (
          <Skeleton key={index} height={16} />
        ))}
      </Stack>
    );
  }
  const rows = manifestRows(review);
  const { external_reads: reads, ui_routes: routes } = review.generatedFeatures;
  return (
    <Stack gap={8}>
      <span className="text-13 font-medium text-meta">
        {review.installedManifest
          ? t("publish.manifest_comparison")
          : t("publish.manifest_review")}
      </span>
      {review.installedVersion && (
        <Hint>
          {review.installedManifest
            ? t("publish.compare_version", { version: review.installedVersion })
            : t("publish.baseline_unavailable", {
                version: review.installedVersion,
              })}
        </Hint>
      )}
      <TableScroll vertical className="max-h-320">
        <Table stickyHead>
          <thead>
            <tr>
              <Th className="w-220">{t("publish.manifest_path")}</Th>
              <Th>{t("publish.manifest_value")}</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.path}>
                <Td className="align-top">
                  <Mono size={12} color="text" className="wrap-anywhere">
                    {row.path}
                  </Mono>
                </Td>
                <Td className="align-top">
                  <div className="flex min-w-0 flex-col gap-2 py-8 text-13 wrap-anywhere whitespace-pre-wrap">
                    {row.change && (
                      <Status tone={CHANGE_TONE[row.change]} size={12}>
                        {t(`publish.change_${row.change}`)}
                      </Status>
                    )}
                    {row.previous !== undefined && (
                      <del className="text-meta">{row.previous}</del>
                    )}
                    {row.next !== undefined && (
                      <span className="text-text">{row.next}</span>
                    )}
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </TableScroll>
      {(reads.length > 0 || routes.length > 0) && (
        <details>
          <summary className="cursor-pointer text-13 text-meta">
            {t("publish.generated_features")}
          </summary>
          <div className="mt-8">
            <Pre>{JSON.stringify(review.generatedFeatures, null, 2)}</Pre>
          </div>
        </details>
      )}
    </Stack>
  );
}
