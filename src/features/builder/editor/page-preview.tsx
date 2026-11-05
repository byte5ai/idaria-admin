"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  Hint,
  IconButton,
  InlineNotice,
  Row,
  Skeleton,
  Spacer,
  Stack,
  TextLink,
} from "@/components/ui";

import { useWorkspace } from "../workspace-context";

const HINT_KEY: Record<string, string> = {
  "builder.preview_cold": "preview_cold",
  "builder.ui_route_not_found": "route_not_found",
  "builder.preview_capture_missing": "capture_missing",
  "builder.preview_proxy_failed": "proxy_failed",
  fetch_failed: "fetch_failed",
};

type ProbeError = { code: string; message: string };

export function PagePreview({
  routeId,
  label,
}: {
  routeId: string;
  label: string;
}) {
  const t = useTranslations("builder.editor");
  const { draft, build } = useWorkspace();
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ProbeError | null>(null);
  const inFlight = useRef<AbortController | null>(null);
  const url = `/bot-api/v1/builder/drafts/${encodeURIComponent(draft.id)}/preview/ui-route/${encodeURIComponent(routeId)}?v=${version}`;
  const buildN = build.phase === "ok" ? build.buildN : undefined;

  const probe = useCallback(async () => {
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    setLoading(true);
    const failure = await fetch(url, { signal: controller.signal })
      .then(async (response): Promise<ProbeError | null> => {
        if (response.ok) return null;
        const body = (await response.json().catch(() => ({}))) as {
          code?: string;
          message?: string;
        };
        return {
          code: body.code ?? `http_${response.status}`,
          message:
            body.message ?? t("page.preview_http", { status: response.status }),
        };
      })
      .catch((err: unknown): ProbeError | null => {
        if (err instanceof Error && err.name === "AbortError") return null;
        return {
          code: "fetch_failed",
          message: err instanceof Error ? err.message : String(err),
        };
      });
    if (controller.signal.aborted) return;
    setError(failure);
    setLoading(false);
  }, [t, url]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- probes the preview route
    void probe();
    return () => inFlight.current?.abort();
  }, [probe, buildN]);

  const hint = error ? HINT_KEY[error.code] : undefined;

  return (
    <Stack gap={8}>
      <Row gap={8}>
        <span className="text-13 font-medium text-meta">
          {t("page.preview_title")}
        </span>
        <Hint>{label}</Hint>
        <Spacer />
        <IconButton
          icon="refresh"
          size={26}
          label={t("page.preview_refresh")}
          onClick={() => setVersion((value) => value + 1)}
        />
        <TextLink href={url} external icon="external">
          {t("page.preview_open")}
        </TextLink>
      </Row>
      {error ? (
        <InlineNotice
          tone="warn"
          title={t("page.preview_unavailable")}
          actions={
            <Hint className="wrap-anywhere">{`${error.code}: ${error.message}`}</Hint>
          }
        >
          {hint ? t(`page.preview_hint_${hint}`) : undefined}
        </InlineNotice>
      ) : loading ? (
        <Skeleton height={420} className="rounded-editor" />
      ) : (
        <iframe
          key={version}
          src={url}
          title={t("page.preview_frame", { label })}
          sandbox="allow-scripts allow-same-origin"
          className="h-420 w-full rounded-editor border border-line bg-lit"
        />
      )}
    </Stack>
  );
}
