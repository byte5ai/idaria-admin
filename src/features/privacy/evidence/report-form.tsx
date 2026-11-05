"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Field,
  InlineNotice,
  Row,
  Stack,
  Status,
  TextArea,
  TextInput,
} from "@/components/ui";
import { createMissReport } from "@/lib/core/privacy-reports";

export function ReportForm({ turnId }: { turnId: string }) {
  const t = useTranslations("privacy_evidence");
  const [term, setTerm] = useState("");
  const [context, setContext] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">(
    "idle",
  );

  const submit = async () => {
    if (term.trim().length === 0 || state === "sending") return;
    setState("sending");
    await createMissReport({
      term: term.trim(),
      ...(context.trim() ? { description: context.trim() } : {}),
      turnId,
    })
      .then((report) => {
        setState("sent");
        return report;
      })
      .catch(() => setState("failed"));
  };

  if (state === "sent") return <Status tone="ok">{t("report.sent")}</Status>;

  return (
    <Stack>
      <Field label={t("report.term")} required hint={t("report.term_hint")}>
        <TextInput
          mono
          value={term}
          maxLength={200}
          onChange={(event) => setTerm(event.target.value)}
        />
      </Field>
      <Field label={t("report.context")} hint={t("report.context_hint")}>
        <TextArea
          rows={3}
          value={context}
          maxLength={2000}
          onChange={(event) => setContext(event.target.value)}
        />
      </Field>
      {state === "failed" && (
        <InlineNotice tone="down" title={t("report.failed")} />
      )}
      <Row>
        <Button
          size={32}
          variant="primary"
          loading={state === "sending"}
          disabled={term.trim().length === 0}
          onClick={() => void submit()}
        >
          {t("button.submit_report")}
        </Button>
      </Row>
    </Stack>
  );
}
