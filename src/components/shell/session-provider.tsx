"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  type AuthUser,
  getSessionStatus,
  renewSession,
  SESSION_RENEWED_EVENT,
  type SessionEndReason,
} from "@/lib/core/api";
import { removeOtherAccountsChatCaches } from "@/lib/core/chat-cache-key";

/** The warning appears this long before the session ends. */
const WARN_BEFORE_MS = 5 * 60 * 1000;
/** The only thing that can see a revocation on the server. */
const HEARTBEAT_MS = 60 * 1000;
/** Smaller differences between probes are clock jitter. */
const EXPIRY_JITTER_MS = 2000;

export type SessionPhase = "normal" | "warning" | "expired";
export type RenewState = "idle" | "pending" | "refused" | "error";

const PHASE_RANK: Record<SessionPhase, number> = {
  normal: 0,
  warning: 1,
  expired: 2,
};

export type Identity =
  | { kind: "loading" }
  | {
      kind: "authed";
      user: AuthUser;
      /** Server timestamps in ms, for display. */
      expiresAt: number;
      renewableUntil: number | null;
    }
  | { kind: "anon" }
  | { kind: "error"; message: string };

type SessionClock = {
  /** The session's end in this browser's clock (ms). */
  expiresAtLocal: number;
  canRenew: boolean;
};

export type SessionValue = {
  identity: Identity;
  phase: SessionPhase;
  endReason: SessionEndReason;
  clock: SessionClock | null;
  renewState: RenewState;
  /** New end of the session right after a renewal, for the short receipt. */
  renewedUntil: number | null;
  /** Counts confirmed probes. Other readers refresh on it. */
  probeCount: number;
  renew: () => void;
};

const SessionContext = createContext<SessionValue | null>(null);

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession needs a SessionProvider");
  return value;
}

/** To the login form, even while the session is still valid. */
export function relogin() {
  const url = new URL("/login", window.location.origin);
  url.searchParams.set(
    "return",
    window.location.pathname + window.location.search,
  );
  url.searchParams.set("reauth", "1");
  window.location.href = url.href;
}

/**
 * Watches the session: on load, every 60 s and when the tab returns. Network
 * errors and a missing database change nothing, the session is not over then.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [identity, setIdentity] = useState<Identity>({ kind: "loading" });
  const [phase, setPhase] = useState<SessionPhase>("normal");
  const [endReason, setEndReason] = useState<SessionEndReason>("expired");
  const [clock, setClock] = useState<SessionClock | null>(null);
  const [renewState, setRenewState] = useState<RenewState>("idle");
  const [renewedUntil, setRenewedUntil] = useState<number | null>(null);
  const [probeCount, setProbeCount] = useState(0);
  // A session only ever moves forward. A probe sent before a renewal may
  // answer after it and must not shrink the clock again.
  const maxExpiresAt = useRef(0);

  const advancePhase = useCallback((next: SessionPhase) => {
    setPhase((current) =>
      PHASE_RANK[next] > PHASE_RANK[current] ? next : current,
    );
  }, []);

  const recover = useCallback(() => {
    setPhase((current) => (current === "warning" ? "normal" : current));
    setRenewState("idle");
  }, []);

  const applyServerExpiry = useCallback(
    (expiresAt: number, serverNow: number, renewableUntil: number | null) => {
      const effective = Math.max(expiresAt, maxExpiresAt.current);
      maxExpiresAt.current = effective;
      const skewMs = Date.now() - serverNow * 1000;
      const expiresAtLocal = effective * 1000 + skewMs;
      const canRenew = renewableUntil !== null && effective < renewableUntil;
      setClock((previous) =>
        previous !== null &&
        previous.canRenew === canRenew &&
        Math.abs(previous.expiresAtLocal - expiresAtLocal) < EXPIRY_JITTER_MS
          ? previous
          : { expiresAtLocal, canRenew },
      );
      return { effective, expiresAtLocal };
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;

    const probe = async () => {
      await getSessionStatus()
        .then((status) => {
          if (cancelled) return status;
          if (
            !status.authenticated ||
            status.user === null ||
            status.expiresAt === null ||
            status.serverNow === null
          ) {
            setEndReason(status.reason ?? "expired");
            setIdentity((current) =>
              current.kind === "authed" ? current : { kind: "anon" },
            );
            advancePhase("expired");
            return status;
          }
          const { effective, expiresAtLocal } = applyServerExpiry(
            status.expiresAt,
            status.serverNow,
            status.renewableUntil,
          );
          const { user, renewableUntil } = status;
          setIdentity({
            kind: "authed",
            user,
            expiresAt: effective * 1000,
            renewableUntil:
              renewableUntil === null ? null : renewableUntil * 1000,
          });
          setProbeCount((count) => count + 1);
          const remaining = expiresAtLocal - Date.now();
          if (remaining <= 0) advancePhase("expired");
          else if (remaining <= WARN_BEFORE_MS) advancePhase("warning");
          else recover();
          return status;
        })
        .catch((error: unknown) => {
          if (cancelled) return;
          setIdentity((current) =>
            current.kind === "loading"
              ? {
                  kind: "error",
                  message:
                    error instanceof Error ? error.message : String(error),
                }
              : current,
          );
        });
    };

    void probe();
    const heartbeat = window.setInterval(() => void probe(), HEARTBEAT_MS);
    const onVisibility = () => {
      if (document.visibilityState === "visible") void probe();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      window.clearInterval(heartbeat);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [advancePhase, applyServerExpiry, recover]);

  const expiresAtLocal = clock?.expiresAtLocal ?? null;
  useEffect(() => {
    if (expiresAtLocal === null) return undefined;
    const remaining = expiresAtLocal - Date.now();
    const timers: number[] = [];
    if (remaining > WARN_BEFORE_MS) {
      timers.push(
        window.setTimeout(
          () => advancePhase("warning"),
          remaining - WARN_BEFORE_MS,
        ),
      );
    }
    if (remaining > 0) {
      timers.push(window.setTimeout(() => advancePhase("expired"), remaining));
    }
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [expiresAtLocal, advancePhase]);

  useEffect(() => {
    if (renewedUntil === null) return undefined;
    const timer = window.setTimeout(() => setRenewedUntil(null), 5000);
    return () => window.clearTimeout(timer);
  }, [renewedUntil]);

  useEffect(() => {
    const onRenewed = (event: Event) => {
      const detail = (event as CustomEvent<{ expiresAt?: unknown }>).detail;
      const expiresAt = detail?.expiresAt;
      if (typeof expiresAt !== "number") return;
      setIdentity((current) =>
        current.kind === "authed"
          ? { ...current, expiresAt: expiresAt * 1000 }
          : current,
      );
    };
    window.addEventListener(SESSION_RENEWED_EVENT, onRenewed);
    return () => window.removeEventListener(SESSION_RENEWED_EVENT, onRenewed);
  }, []);

  const renew = useCallback(() => {
    setRenewState("pending");
    void renewSession().then((result) => {
      if (!result.ok) {
        setRenewState(result.kind);
        return result;
      }
      const { effective, expiresAtLocal: next } = applyServerExpiry(
        result.expiresAt,
        result.serverNow,
        result.renewableUntil,
      );
      // Clamped to the cap, the renewal can still end inside the warning.
      if (next - Date.now() > WARN_BEFORE_MS) {
        recover();
        setRenewedUntil(effective * 1000);
      } else {
        setRenewState("idle");
      }
      return result;
    });
  }, [applyServerExpiry, recover]);

  // #53 — the browser keeps the chats of the signed-in account only, also
  // when the previous one's session ended without signing out.
  const signedInId = identity.kind === "authed" ? identity.user.id : null;
  useEffect(() => {
    if (signedInId === null) return;
    try {
      removeOtherAccountsChatCaches(window.localStorage, signedInId);
    } catch {
      /* storage blocked — nothing cached either */
    }
  }, [signedInId]);

  const value = useMemo<SessionValue>(
    () => ({
      identity,
      phase,
      endReason,
      clock,
      renewState,
      renewedUntil,
      probeCount,
      renew,
    }),
    [
      identity,
      phase,
      endReason,
      clock,
      renewState,
      renewedUntil,
      probeCount,
      renew,
    ],
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}
