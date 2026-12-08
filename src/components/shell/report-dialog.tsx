"use client";

import { useFormatter, useTranslations } from "next-intl";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import {
  Button,
  Checkbox,
  DeviceCodeFlow,
  type DeviceCodeState,
  Field,
  Hint,
  InlineNotice,
  Modal,
  Pane,
  Pre,
  Row,
  Segmented,
  Skeleton,
  Stack,
  Status,
  type StepItem,
  TextArea,
  TextInput,
  TextLink,
  WizardSteps,
} from "@/components/ui";
import {
  ApiError,
  type CreatedIssue,
  createGithubIssue,
  disconnectGithub,
  getGithubIssueStatus,
  type GithubDeviceStart,
  type GithubIssueStatus,
  type IssueCategory,
  pollGithubConnect,
  previewGithubIssue,
  startGithubConnect,
} from "@/lib/core/api";
import {
  formatDiagnosticsExcerpt,
  hasDiagnostics,
} from "@/lib/core/diagnostics-buffer";
import { PROXY_UPSTREAM_FAILED_CODE } from "@/lib/core/proxy-error-code";

const CATEGORIES: readonly IssueCategory[] = ["bug", "feature", "improvement"];
const MAX_TEXT = 5000;
const MAX_TITLE = 120;
const MAX_BODY = 20000;

type Step = "compose" | "preview" | "done";

type Translate = (
  key: string,
  values?: Record<string, string | number>,
) => string;

function Connection({
  status,
  statusFailed,
  onChanged,
}: {
  status: GithubIssueStatus | null;
  statusFailed: boolean;
  onChanged: () => void;
}) {
  const t = useTranslations("report");
  const [device, setDevice] = useState<
    (GithubDeviceStart & { expiresAt: number }) | null
  >(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pollMs, setPollMs] = useState(5000);

  const connect = async () => {
    setStarting(true);
    setError(null);
    await startGithubConnect()
      .then((start) => {
        setPollMs(Math.max(1, start.interval) * 1000);
        setDevice({ ...start, expiresAt: Date.now() + start.expiresIn * 1000 });
        return start;
      })
      .catch((failure: unknown) => {
        setError(
          failure instanceof ApiError && failure.status === 503
            ? t("connection.not_configured")
            : t("error.generic"),
        );
      });
    setStarting(false);
  };

  const poll = async (): Promise<DeviceCodeState> =>
    pollGithubConnect()
      .then((result): DeviceCodeState => {
        if (result.status === "pending") {
          if (result.interval) setPollMs(result.interval * 1000);
          return "running";
        }
        if (result.status === "authorized") return "success";
        if (result.status === "denied") return "denied";
        return result.status === "expired" ? "expired" : "failed";
      })
      // A failed poll says nothing about the authorization. Ask again.
      .catch((): DeviceCodeState => "running");

  const settled = (state: DeviceCodeState) => {
    setDevice(null);
    if (state === "success") {
      onChanged();
      return;
    }
    setError(
      state === "denied" ? t("connection.denied") : t("connection.expired"),
    );
  };

  const disconnect = async () => {
    await disconnectGithub()
      .then((result) => result)
      .catch(() => undefined);
    onChanged();
  };

  if (statusFailed) {
    return <Hint>{t("connection.unavailable")}</Hint>;
  }
  if (status === null) return <Skeleton width={180} />;
  if (!status.oauthConfigured) {
    return <Hint>{t("connection.not_configured")}</Hint>;
  }
  if (status.connected) {
    return (
      <Row gap={14}>
        <Status tone="ok">
          {status.login
            ? t("connection.connected_as", { login: status.login })
            : t("connection.connected")}
        </Status>
        <TextLink onClick={() => void disconnect()}>
          {t("button.disconnect")}
        </TextLink>
      </Row>
    );
  }
  if (device) {
    return (
      <Pane pad={16}>
        <DeviceCodeFlow
          message={t("connection.device_message")}
          code={device.userCode}
          verificationUrl={device.verificationUri}
          expiresAt={device.expiresAt}
          onPoll={poll}
          pollIntervalMs={pollMs}
          onSettled={settled}
          footnote={
            <TextLink onClick={() => setDevice(null)}>
              {t("button.cancel")}
            </TextLink>
          }
        />
      </Pane>
    );
  }
  return (
    <Stack gap={8}>
      <Row gap={14}>
        <Hint>{t("connection.intro")}</Hint>
        <Button size={32} loading={starting} onClick={() => void connect()}>
          {t("button.connect")}
        </Button>
      </Row>
      {error && <Hint className="text-status-danger">{error}</Hint>}
    </Stack>
  );
}

function Counter({ current, max }: { current: number; max: number }) {
  const t = useTranslations("report");
  const format = useFormatter();
  return (
    <span className="text-12 whitespace-nowrap text-meta tabular-nums">
      {t("counter", {
        current: format.number(current),
        max: format.number(max),
      })}
    </span>
  );
}

const MARKDOWN =
  "flex flex-col gap-8 rounded-control border border-line-strong bg-lit px-12 py-10 text-14 leading-[1.55] text-text [&_a]:text-ink [&_code]:font-mono [&_code]:text-13 [&_h1]:text-16 [&_h1]:font-medium [&_h1]:text-ink [&_h2]:text-15 [&_h2]:font-medium [&_h2]:text-ink [&_h3]:text-14 [&_h3]:font-medium [&_h3]:text-ink [&_ol]:list-decimal [&_ol]:pl-20 [&_ul]:list-disc [&_ul]:pl-20";

function Preview({ source, empty }: { source: string; empty: string }) {
  if (!source.trim()) return <Hint>{empty}</Hint>;
  return (
    <div className={MARKDOWN}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{source}</ReactMarkdown>
    </div>
  );
}

function ComposeStep({
  category,
  setCategory,
  text,
  setText,
  diagnosticsAvailable,
  attach,
  setAttach,
}: {
  category: IssueCategory;
  setCategory: (value: IssueCategory) => void;
  text: string;
  setText: (value: string) => void;
  diagnosticsAvailable: boolean;
  attach: boolean;
  setAttach: (value: boolean) => void;
}) {
  const t = useTranslations("report");
  return (
    <>
      <Stack gap={6}>
        <span className="text-13 font-medium text-meta">
          {t("label.category")}
        </span>
        <Segmented
          aria-label={t("label.category")}
          options={CATEGORIES.map((value) => ({
            value,
            label: t(`category.${value}`),
          }))}
          value={category}
          onChange={setCategory}
        />
      </Stack>
      <Field
        label={t("label.text")}
        required
        aside={<Counter current={text.length} max={MAX_TEXT} />}
        error={text.length > MAX_TEXT ? t("error.text_too_long") : undefined}
      >
        <TextArea
          rows={6}
          autoFocus
          placeholder={t("label.text_placeholder")}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </Field>
      {diagnosticsAvailable && (
        <Stack gap={8}>
          <Checkbox
            label={t("diagnostics.attach")}
            description={t("diagnostics.attach_hint")}
            checked={attach}
            onChange={(event) => setAttach(event.target.checked)}
          />
          {attach && (
            <details>
              <summary className="cursor-pointer text-13 text-meta">
                {t("diagnostics.preview")}
              </summary>
              <Pre>{formatDiagnosticsExcerpt()}</Pre>
            </details>
          )}
        </Stack>
      )}
    </>
  );
}

function ReviewStep({
  title,
  setTitle,
  body,
  setBody,
  diagnostics,
}: {
  title: string;
  setTitle: (value: string) => void;
  body: string;
  setBody: (value: string) => void;
  diagnostics: string | null;
}) {
  const t = useTranslations("report");
  const [tab, setTab] = useState<"edit" | "preview">("edit");
  return (
    <>
      <InlineNotice tone="warn" title={t("review.public_title")}>
        {t("review.public_body")}
      </InlineNotice>
      <Field label={t("label.title")} required>
        <TextInput
          value={title}
          maxLength={MAX_TITLE}
          onChange={(event) => setTitle(event.target.value)}
          trailing={<Counter current={title.length} max={MAX_TITLE} />}
        />
      </Field>
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between">
          <span className="text-13 font-medium text-meta">
            {t("label.body")}
          </span>
          <Segmented
            aria-label={t("label.body")}
            options={[
              { value: "edit", label: t("button.edit") },
              { value: "preview", label: t("button.preview") },
            ]}
            value={tab}
            onChange={setTab}
          />
        </div>
        {tab === "edit" ? (
          <Field
            label=""
            aside={<Counter current={body.length} max={MAX_BODY} />}
          >
            <TextArea
              rows={6}
              aria-label={t("label.body")}
              value={body}
              maxLength={MAX_BODY}
              onChange={(event) => setBody(event.target.value)}
            />
          </Field>
        ) : (
          <Preview source={body} empty={t("review.empty_preview")} />
        )}
      </div>
      {diagnostics !== null && (
        <details>
          <summary className="cursor-pointer text-13 text-meta">
            {t("diagnostics.read_only")}
          </summary>
          <Pre>{diagnostics}</Pre>
        </details>
      )}
    </>
  );
}

function stepItems(step: Step, t: Translate): StepItem[] {
  const order: Step[] = ["compose", "preview", "done"];
  const current = order.indexOf(step);
  const stateOf = (index: number): StepItem["state"] => {
    if (step === "done" || index < current) return "done";
    return index === current ? "current" : "pending";
  };
  return [
    { label: t("step.compose"), state: stateOf(0) },
    { label: t("step.review"), state: stateOf(1) },
    { label: t("step.done"), state: stateOf(2) },
  ];
}

function reviewError(failure: unknown, t: Translate) {
  if (failure instanceof ApiError) {
    if (failure.code === "invalid_diagnostics") return t("error.diagnostics");
    if (failure.status === 429) return t("error.rate_limited");
    if (failure.status === 503) return t("error.no_llm");
    // idaria-admin#73 — a 502 from the proxy itself means the core is gone,
    // not that the rewording failed.
    if (failure.status === 502 && failure.code !== PROXY_UPSTREAM_FAILED_CODE)
      return t("error.reformulate");
  }
  return t("error.generic");
}

/** The form lives as long as the dialog is open. */
function ReportFlow({ onClose }: { onClose: () => void }) {
  const t = useTranslations("report");
  const [step, setStep] = useState<Step>("compose");
  const [category, setCategory] = useState<IssueCategory>("bug");
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [attach, setAttach] = useState(false);
  const [diagnosticsRaw, setDiagnosticsRaw] = useState<string | null>(null);
  const [diagnostics, setDiagnostics] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedIssue | null>(null);
  const [status, setStatus] = useState<GithubIssueStatus | null>(null);
  const [statusFailed, setStatusFailed] = useState(false);
  const [diagnosticsAvailable] = useState(() => hasDiagnostics());
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const refreshStatus = useCallback(async () => {
    await getGithubIssueStatus()
      .then((next) => {
        if (mounted.current) {
          setStatus(next);
          setStatusFailed(false);
        }
        return next;
      })
      .catch(() => {
        if (mounted.current) setStatusFailed(true);
      });
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void refreshStatus(), 0);
    return () => window.clearTimeout(timer);
  }, [refreshStatus]);

  const goOn = async () => {
    const trimmed = text.trim();
    if (!trimmed || trimmed.length > MAX_TEXT) return;
    setBusy(true);
    setError(null);
    // The snapshot freezes here: what was reviewed is what gets filed.
    const snapshot = attach ? formatDiagnosticsExcerpt() : null;
    await previewGithubIssue({
      text: trimmed,
      category,
      diagnostics: snapshot ?? undefined,
    })
      .then((preview) => {
        setTitle(preview.title.slice(0, MAX_TITLE));
        setBody(preview.body.slice(0, MAX_BODY));
        setDiagnostics(preview.diagnostics ?? null);
        setDiagnosticsRaw(snapshot);
        setStep("preview");
        return preview;
      })
      .catch((failure: unknown) => setError(reviewError(failure, t)));
    setBusy(false);
  };

  const create = async () => {
    if (!title.trim() || !body.trim()) return;
    setBusy(true);
    setError(null);
    await createGithubIssue({
      title: title.trim(),
      body: body.trim(),
      category,
      diagnostics: diagnosticsRaw ?? undefined,
    })
      .then((issue) => {
        setCreated(issue);
        setStep("done");
        return issue;
      })
      .catch((failure: unknown) => {
        if (failure instanceof ApiError && failure.status === 409) {
          setError(t("error.not_connected"));
          void refreshStatus();
          return;
        }
        setError(
          failure instanceof ApiError && failure.code === "invalid_diagnostics"
            ? t("error.diagnostics")
            : t("error.generic"),
        );
      });
    setBusy(false);
  };

  const again = () => {
    setStep("compose");
    setText("");
    setTitle("");
    setBody("");
    setAttach(false);
    setDiagnostics(null);
    setDiagnosticsRaw(null);
    setCreated(null);
    setError(null);
  };

  const connected = status?.connected ?? false;
  let footer: ReactNode;
  if (step === "compose") {
    footer = (
      <>
        <Button variant="ghost" disabled={busy} onClick={onClose}>
          {t("button.cancel")}
        </Button>
        <Button
          variant="primary"
          loading={busy}
          disabled={!text.trim() || text.length > MAX_TEXT}
          onClick={() => void goOn()}
        >
          {t("button.next")}
        </Button>
      </>
    );
  } else if (step === "preview") {
    footer = (
      <>
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() => setStep("compose")}
        >
          {t("button.back")}
        </Button>
        <Button
          variant="primary"
          loading={busy}
          disabled={!connected || !title.trim() || !body.trim()}
          onClick={() => void create()}
        >
          {t("button.create")}
        </Button>
      </>
    );
  } else {
    footer = (
      <>
        <Button variant="ghost" onClick={again}>
          {t("button.another")}
        </Button>
        <Button variant="primary" onClick={onClose}>
          {t("button.close")}
        </Button>
      </>
    );
  }

  return (
    <ReportFrame
      step={step}
      footer={footer}
      onClose={busy ? undefined : onClose}
    >
      <div className="flex min-w-0 flex-col gap-16">
        <WizardSteps steps={stepItems(step, t)} />
        {step !== "done" && (
          <Connection
            status={status}
            statusFailed={statusFailed}
            onChanged={() => void refreshStatus()}
          />
        )}
        {step === "compose" && (
          <ComposeStep
            category={category}
            setCategory={setCategory}
            text={text}
            setText={setText}
            diagnosticsAvailable={diagnosticsAvailable}
            attach={attach}
            setAttach={setAttach}
          />
        )}
        {step === "preview" && (
          <ReviewStep
            title={title}
            setTitle={setTitle}
            body={body}
            setBody={setBody}
            diagnostics={diagnostics}
          />
        )}
        {step === "done" && created && (
          <Row gap={14}>
            <Status tone="ok">
              {t("done.created", { number: created.number })}
            </Status>
            <TextLink href={created.htmlUrl} external icon="external">
              {t("button.open_on_github")}
            </TextLink>
          </Row>
        )}
        {error && (
          <InlineNotice tone="down" title={t("error.title")}>
            {error}
          </InlineNotice>
        )}
      </div>
    </ReportFrame>
  );
}

function ReportFrame({
  step,
  footer,
  onClose,
  children,
}: {
  step: Step;
  footer: ReactNode;
  onClose?: () => void;
  children: ReactNode;
}) {
  const t = useTranslations("report");
  const description = t(`description.${step}`);
  return (
    <Modal
      open
      width={620}
      title={t("title")}
      description={description}
      footer={footer}
      onClose={onClose}
    >
      {children}
    </Modal>
  );
}

/** Public GitHub issue, reworded by the connected LLM. */
export function ReportDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return open ? <ReportFlow onClose={onClose} /> : null;
}
