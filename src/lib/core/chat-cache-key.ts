/**
 * #2461 (core ADR-0397) — the browser chat cache belongs to one installation
 * and one account.
 *
 * `localStorage` belongs to the address, not to the installation behind it. A
 * browser that once talked to another installation at the same address kept
 * that installation's chats and pushed them into the new one. The kernel now
 * names itself (`instanceId`) and the caller (`accountId`) in the chat list,
 * and the cache lives under a key made of both. Every chat write carries the
 * installation it is meant for ({@link CHAT_INSTANCE_HEADER}); the kernel
 * refuses one meant for another installation.
 *
 * Pure helpers, no React: the hook in `chat-sessions.ts` uses them.
 */

/** The installation and account a chat cache belongs to. */
export interface ChatCacheIdentity {
  instanceId: string;
  accountId: string;
}

/** The kernel's header naming the installation a chat write is meant for. */
export const CHAT_INSTANCE_HEADER = "x-idaria-instance";

/** The cache before #2461: one per address. Read once, then removed. */
export const LEGACY_SESSIONS_KEY = "odoo-bot-chat-sessions";
export const LEGACY_ACTIVE_KEY = "odoo-bot-chat-active-id";
export const LEGACY_SCOPE_KEY = "odoo-bot-scope";

const SESSIONS_PREFIX = "idaria-chat-sessions:";
const ACTIVE_PREFIX = "idaria-chat-active-id:";

export interface ChatCacheKeys {
  sessions: string;
  active: string;
}

export function chatCacheKeys(identity: ChatCacheIdentity): ChatCacheKeys {
  const suffix = `${identity.instanceId}:${identity.accountId}`;
  return {
    sessions: `${SESSIONS_PREFIX}${suffix}`,
    active: `${ACTIVE_PREFIX}${suffix}`,
  };
}

function isIdentityPart(v: unknown): v is string {
  return typeof v === "string" && v.length > 0 && v.length <= 200;
}

/**
 * The identity the kernel named in a list answer, or `null` when it named
 * none (a kernel from before #2461, or no account).
 */
export function identityFromList(body: unknown): ChatCacheIdentity | null {
  if (typeof body !== "object" || body === null) return null;
  const b = body as Record<string, unknown>;
  const instanceId = b["instanceId"];
  const accountId = b["accountId"];
  if (!isIdentityPart(instanceId) || !isIdentityPart(accountId)) return null;
  return { instanceId, accountId };
}

/** The fields of a cached chat these rules read. */
export interface AckedChat {
  id: string;
  /** The installation that stored this chat; absent = never acknowledged. */
  ackedBy?: string;
}

/**
 * What hydration does with a chat only the browser has. A chat the server
 * never acknowledged (its first PUT failed) is pushed: that is the catch-up.
 * One it acknowledged and no longer has was deleted, purged or lost with a
 * restore, and is dropped, never pushed back.
 */
export function localOnlyAction(chat: AckedChat): "push" | "drop" {
  return chat.ackedBy === undefined ? "push" : "drop";
}

/**
 * The pre-#2461 cache, taken over once: only chats whose id the server lists
 * for this account (it stored them, so they are acknowledged); the rest is
 * dropped without a push.
 */
export function adoptLegacyChats<T extends AckedChat>(
  legacy: readonly T[],
  serverIds: ReadonlySet<string>,
  instanceId: string,
): T[] {
  return legacy
    .filter((chat) => serverIds.has(chat.id))
    .map((chat) => ({ ...chat, ackedBy: instanceId }));
}

/**
 * Once an installation is confirmed, the caches this browser holds for other
 * installations go: their chats are on those servers, and a transcript of a
 * replaced installation should not stay readable in the browser.
 */
export function removeOtherInstallationCaches(
  storage: Storage,
  identity: ChatCacheIdentity,
): void {
  try {
    const stale: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (!key) continue;
      const prefix = [SESSIONS_PREFIX, ACTIVE_PREFIX].find((p) =>
        key.startsWith(p),
      );
      if (!prefix) continue;
      if (!key.startsWith(`${prefix}${identity.instanceId}:`)) stale.push(key);
    }
    for (const key of stale) storage.removeItem(key);
  } catch {
    /* storage blocked — nothing cached either */
  }
}

const RELOAD_GUARD_KEY = "idaria-chat-instance-reload-at";
const RELOAD_GUARD_MS = 60_000;

/**
 * Whether the page may reload because the server is another installation or
 * account than its cache: at most once a minute per tab, so a server that
 * keeps answering inconsistently cannot loop the page.
 */
export function mayReloadForIdentity(
  storage: Storage,
  now: number = Date.now(),
): boolean {
  try {
    const last = Number(storage.getItem(RELOAD_GUARD_KEY) ?? "0");
    if (Number.isFinite(last) && now - last < RELOAD_GUARD_MS) return false;
    storage.setItem(RELOAD_GUARD_KEY, String(now));
    return true;
  } catch {
    return false;
  }
}
