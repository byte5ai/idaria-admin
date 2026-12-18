import {
  classifyProviderError,
  resolveProviderErrorMessage,
} from "@/lib/core/provider-error-message";

import type { TurnError } from "./chat-model";

/**
 * Where a failed turn stopped, as the core reports it on the stream's `error`
 * event (ADR 0404 in the core). Since the core stopped sending the thrown
 * text, `stage` and `correlationId` are all a failed turn says; the message
 * is the core's own sentence in the turn's language, which can differ from
 * the UI's, so the chat shows its own text per stage.
 */
export const TURN_FAILURE_STAGES = ["model", "limit", "internal"] as const;
export type TurnFailureStage = (typeof TURN_FAILURE_STAGES)[number];

/** Translator of the `workbench` namespace. */
type Translate = (key: string) => string;

/** A failure ready to show: the text and its kind (the kind picks the action). */
export type ResolvedTurnFailure = {
  readonly text: string;
  readonly kind: TurnError["kind"];
  /** Raw technical text that belongs behind the details toggle. */
  readonly detail?: string;
};

const PROVIDER_KEYS: Record<string, string> = {
  errorProviderAuth: "error.provider_auth",
  errorProviderRateLimit: "error.provider_rate_limit",
  errorProviderOverloaded: "error.provider_overloaded",
  errorProviderGeneric: "error.provider_generic",
};

/**
 * The stage an `error` event carries, or `undefined` when it carries none (an
 * older core, or a fixed routing notice). A stage this UI does not know yet
 * reads as `internal`, as the core's contract asks.
 */
export function turnFailureStage(event: unknown): TurnFailureStage | undefined {
  if (typeof event !== "object" || event === null) return undefined;
  const stage = (event as { stage?: unknown }).stage;
  if (typeof stage !== "string") return undefined;
  return (TURN_FAILURE_STAGES as readonly string[]).includes(stage)
    ? (stage as TurnFailureStage)
    : "internal";
}

/**
 * The text of an in-band `error` event. With a stage: the UI's sentence for
 * that stage, never the core's message (it already names the reference, which
 * the chat shows once, as the support id). The provider hints (key rejected,
 * rate limit, overloaded) need the provider's text, which a stage does not
 * carry, so a staged failure never claims one. Without a stage: the message
 * is classified as before.
 */
export function resolveStreamFailure(
  event: { readonly message: string; readonly stage?: unknown },
  t: Translate,
): ResolvedTurnFailure {
  const stage = turnFailureStage(event);
  if (stage !== undefined) {
    // `model` keeps the jump to LLM access: a refused key is one of its causes.
    return {
      text: t(`error.turn_failed.${stage}`),
      kind: stage === "model" ? "model" : "generic",
    };
  }
  return resolveRawFailure(event.message, t);
}

/** A failure known only by its text (an HTTP failure, a transport error). */
export function resolveRawFailure(
  raw: string,
  t: Translate,
): ResolvedTurnFailure {
  return {
    text: resolveProviderErrorMessage(raw, (key) =>
      t(PROVIDER_KEYS[key] ?? "error.provider_generic"),
    ),
    kind: classifyProviderError(raw),
  };
}

/**
 * A transport error of the browser (`fetch` or the stream read rejected). Its
 * message is the browser's own wording, English and different per engine, so
 * it is only the detail. Once the core has accepted the turn it finishes and
 * stores it without the client (`/chat/stream` keeps draining), so the text
 * says the answer comes with a reload instead of calling the turn failed.
 */
export function resolveTransportFailure(
  raw: string,
  accepted: boolean,
  t: Translate,
): ResolvedTurnFailure {
  const detail = raw.trim();
  return {
    text: t(accepted ? "error.connection_lost" : "error.unreachable"),
    kind: accepted ? "connection_lost" : "generic",
    ...(detail ? { detail } : {}),
  };
}

/**
 * The text a failed turn stores and shows: the failure, then the support id
 * once. `errorLead` in `turn-notices.tsx` cuts that last paragraph off again
 * and shows the id as a code chip.
 */
export function failureRecordText(
  failure: ResolvedTurnFailure,
  supportId: string | undefined,
  supportRef: (id: string) => string,
): string {
  return supportId
    ? `${failure.text}\n\n${supportRef(supportId)}`
    : failure.text;
}
