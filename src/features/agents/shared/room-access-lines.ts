import type {
  RoomAccessOutcome,
  RoomAccessResult,
  RoomAccessRoom,
  RoomAccessSource,
  UncoveredPerson,
} from "./room-access";

/** The name a surface already knows for a conversation, if any. */
export type RoomLabelOf = (
  channelType: string,
  conversationId: string,
) => string | undefined;

export type KnownConversation = {
  channelType: string;
  key: string;
  label: string;
};

/** Looks conversation names up by channel type and key. */
export function roomLabelIndex(
  known: readonly KnownConversation[],
): RoomLabelOf {
  const byKey = new Map(
    known
      // A label that only repeats the key is no name.
      .filter((entry) => entry.label !== "" && entry.label !== entry.key)
      .map((entry) => [`${entry.channelType}\u0000${entry.key}`, entry.label]),
  );
  return (channelType, conversationId) =>
    byKey.get(`${channelType}\u0000${conversationId}`);
}

const SHORT_HEAD = 10;
const SHORT_TAIL = 4;

/** A conversation id short enough for a line: head … tail. */
export function shortConversationId(id: string): string {
  if (id.length <= SHORT_HEAD + SHORT_TAIL + 1) return id;
  return `${id.slice(0, SHORT_HEAD)}…${id.slice(-SHORT_TAIL)}`;
}

/** One room as the availability words it. */
export type RoomAccessLine = {
  channelType: string;
  conversationId: string;
  /** The known name; else the id, shortened. */
  label: string;
  /** `false`: `label` is the shortened id (shown in mono). */
  named: boolean;
  /** Invitation first, then binding. */
  sources: RoomAccessSource[];
  /** People whose access holds now. */
  active: number;
  /** People whose giver may no longer use the agent. */
  resting: number;
  /** Who gave the access that holds, each once. */
  givers: string[];
  /** Whose access rests, because they may no longer use the agent. */
  restingGivers: string[];
  notCovered: UncoveredPerson[];
  /** The last invitation gave nobody anything, and why. */
  refusal: RoomAccessOutcome | null;
  botPresent: boolean;
};

const SOURCE_ORDER: readonly RoomAccessSource[] = ["invitation", "binding"];

const unique = (values: readonly string[]) => [...new Set(values)];

export function roomAccessLine(
  room: RoomAccessRoom,
  labelOf: RoomLabelOf,
): RoomAccessLine {
  const known = labelOf(room.channelType, room.conversationId);
  const holding = room.covered.filter((person) => person.giverHolds);
  const resting = room.covered.filter((person) => !person.giverHolds);
  const giverOf = (person: RoomAccessRoom["covered"][number]) =>
    person.givenBy ?? person.operator ?? [];
  const outcome = room.lastInvitation?.outcome ?? null;
  return {
    channelType: room.channelType,
    conversationId: room.conversationId,
    label: known ?? shortConversationId(room.conversationId),
    named: known !== undefined,
    sources: SOURCE_ORDER.filter((source) => room.sources.includes(source)),
    active: holding.length,
    resting: resting.length,
    givers: unique(holding.flatMap(giverOf)),
    restingGivers: unique(resting.flatMap(giverOf)),
    notCovered: room.lastInvitation?.notCovered ?? [],
    refusal: outcome === "granted" ? null : outcome,
    botPresent: room.botPresent,
  };
}

/** Rooms with somebody covered first, then by name. */
export function roomAccessLines(
  rooms: readonly RoomAccessRoom[],
  labelOf: RoomLabelOf,
): RoomAccessLine[] {
  return rooms
    .map((room) => roomAccessLine(room, labelOf))
    .sort(
      (a, b) =>
        Number(b.active > 0) - Number(a.active > 0) ||
        a.label.localeCompare(b.label),
    );
}

export type RoomAccessTotal = {
  /** Rooms where somebody has the agent now. */
  rooms: number;
  /** People who have it in at least one room, each once. */
  people: number;
};

export function roomAccessTotal(
  rooms: readonly RoomAccessRoom[],
): RoomAccessTotal {
  const open = rooms.map((room) =>
    room.covered
      .filter((person) => person.giverHolds)
      .map((person) => person.principal),
  );
  return {
    rooms: open.filter((people) => people.length > 0).length,
    people: new Set(open.flat()).size,
  };
}

/** What the canvas says after a line or a refresh. */
export type RoomAccessFeedback = {
  tone: "info" | "warn";
  /** `granted_none`: the roster was read but named nobody to cover. */
  key: RoomAccessOutcome | "granted_none";
  covered: number;
  notCovered: number;
  detail: string | null;
};

/** `null`: the kernel did not say (older kernel); then nothing is shown. */
export function roomAccessFeedback(
  result: RoomAccessResult | null,
): RoomAccessFeedback | null {
  if (!result) return null;
  const { status, covered, notCovered, detail } = result;
  const key = status === "granted" && covered === 0 ? "granted_none" : status;
  return {
    tone: key === "granted" ? "info" : "warn",
    key,
    covered,
    notCovered,
    detail,
  };
}
