/**
 * How the lines between agents run in the org chart. The tree's lines are
 * the main statement: square, from the foot of a lead to the head of each
 * member. „May ask“ is the lighter second kind: an arc across the tree, or,
 * between a lead and its member, a companion of the tree's own line.
 */

export type Box = { x: number; y: number; width: number; height: number };

export type PeerPath = { path: string; labelX: number; labelY: number };

/** Where an arc leaves and enters, measured from the middle of a card. */
export const PEER_OUT = 70;
export const PEER_IN = 40;
/** How far an arc stands off the level: at least, at most, per px of span. */
export const PEER_RISE_MIN = 26;
export const PEER_RISE_MAX = 64;
const RISE_PER_SPAN = 0.08;
/** A cubic reaches three quarters of the way to its control points. */
const APEX = 0.75;
/** Between two levels: how far an arc stands beside the middle of the cards. */
const LEVEL_SHIFT = 50;
/** The corners of the tree's lines. */
const CORNER = 10;
/** „May ask“ beside the tree's line: how far beside it. */
export const ALONG_SHIFT = 12;

const round = (value: number) => Math.round(value * 10) / 10;

type Spot = { x: number; y: number };

/** Down (or up), across at `turnY`, and on: square, with soft corners. */
function elbow(from: Spot, to: Spot, turnY: number): string {
  if (Math.abs(to.x - from.x) < 1) {
    return `M ${round(from.x)},${round(from.y)} L ${round(to.x)},${round(to.y)}`;
  }
  const across = Math.sign(to.x - from.x);
  const leave = Math.sign(turnY - from.y) || 1;
  const arrive = Math.sign(to.y - turnY) || 1;
  const corner = Math.min(
    CORNER,
    Math.abs(to.x - from.x) / 2,
    Math.abs(turnY - from.y),
    Math.abs(to.y - turnY),
  );
  return [
    `M ${round(from.x)},${round(from.y)}`,
    `V ${round(turnY - leave * corner)}`,
    `Q ${round(from.x)},${round(turnY)} ${round(from.x + across * corner)},${round(turnY)}`,
    `H ${round(to.x - across * corner)}`,
    `Q ${round(to.x)},${round(turnY)} ${round(to.x)},${round(turnY + arrive * corner)}`,
    `V ${round(to.y)}`,
  ].join(" ");
}

const middle = (box: Box) => box.x + box.width / 2;

/**
 * The tree's line from a lead to a member. It turns `turnGap` above the
 * member, so the lines to all members of a level share one bar.
 */
export function treePath(lead: Box, member: Box, turnGap: number): PeerPath {
  const from = { x: middle(lead), y: lead.y + lead.height };
  const to = { x: middle(member), y: member.y };
  const turnY = to.y - turnGap;
  return {
    path: elbow(from, to, turnY),
    labelX: round(to.x),
    labelY: round(turnY),
  };
}

/**
 * A member asking its lead: beside the tree's line, from the member up. The
 * other direction needs no line, the team's own says it.
 */
export function alongTreePath(
  lead: Box,
  member: Box,
  turnGap: number,
): PeerPath {
  const top = { x: middle(lead) - ALONG_SHIFT, y: lead.y + lead.height };
  const bottom = { x: middle(member) - ALONG_SHIFT, y: member.y };
  // Off the tree's bar, so the companion never lies on it.
  const turnY =
    member.y - turnGap - ALONG_SHIFT * Math.sign(bottom.x - top.x || 1);
  return {
    path: elbow(bottom, top, turnY),
    labelX: round(bottom.x),
    labelY: round((turnY + bottom.y) / 2),
  };
}

/** „May ask“ across the tree: an arc over a level, or a curve between two. */
export function askPath(source: Box, target: Box): PeerPath {
  const sourceMid = middle(source);
  const targetMid = middle(target);
  const sameLevel = Math.abs(source.y - target.y) < source.height / 2;

  if (sameLevel) {
    const direction = targetMid >= sourceMid ? 1 : -1;
    const fromX = sourceMid + direction * PEER_OUT;
    const toX = targetMid - direction * PEER_IN;
    const rise = Math.min(
      PEER_RISE_MAX,
      Math.max(PEER_RISE_MIN, Math.abs(toX - fromX) * RISE_PER_SPAN),
    );
    const pull = rise / APEX;
    return {
      path: `M ${round(fromX)},${round(source.y)} C ${round(fromX)},${round(source.y - pull)} ${round(toX)},${round(target.y - pull)} ${round(toX)},${round(target.y)}`,
      labelX: round((fromX + toX) / 2),
      labelY: round((source.y + target.y) / 2 - rise),
    };
  }

  // Two levels: from the facing edge of one card to the facing edge of the other.
  const down = target.y > source.y;
  const fromX = sourceMid - LEVEL_SHIFT;
  const toX = targetMid - LEVEL_SHIFT;
  const fromY = down ? source.y + source.height : source.y;
  const toY = down ? target.y : target.y + target.height;
  const midY = (fromY + toY) / 2;
  return {
    path: `M ${round(fromX)},${round(fromY)} C ${round(fromX)},${round(midY)} ${round(toX)},${round(midY)} ${round(toX)},${round(toY)}`,
    labelX: round((fromX + toX) / 2),
    labelY: round(midY),
  };
}

/** A further lead's line: how far its level runs stand off the cards. */
export const CROSS_GUTTER = 24;
/** And how far beside the middle it leaves and arrives: the tree's own line stands there. */
export const CROSS_SHIFT = 28;
/** Room a line keeps from a card it passes. */
const CROSS_CLEAR = 10;
/** Where a lane between two cards runs, from a card's edge. */
const CROSS_LANE = 20;

/** Square through the points, with soft corners. */
function squarePath(points: readonly Spot[]): string {
  const turns = points.filter(
    (point, index) =>
      index === 0 ||
      Math.abs(point.x - points[index - 1].x) >= 1 ||
      Math.abs(point.y - points[index - 1].y) >= 1,
  );
  const length = (a: Spot, b: Spot) =>
    Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  const towards = (from: Spot, to: Spot, by: number): Spot => ({
    x: from.x + Math.sign(to.x - from.x) * by,
    y: from.y + Math.sign(to.y - from.y) * by,
  });
  return turns
    .map((point, index) => {
      if (index === 0) return `M ${round(point.x)},${round(point.y)}`;
      const next = turns[index + 1];
      if (next === undefined) return `L ${round(point.x)},${round(point.y)}`;
      const corner = Math.min(
        CORNER,
        length(turns[index - 1], point) / 2,
        length(point, next) / 2,
      );
      const before = towards(point, turns[index - 1], corner);
      const after = towards(point, next, corner);
      return `L ${round(before.x)},${round(before.y)} Q ${round(point.x)},${round(point.y)} ${round(after.x)},${round(after.y)}`;
    })
    .join(" ");
}

/**
 * The line from a further lead to a member that stands under another one.
 * Same kind of line as the tree's, but the member is not below this lead:
 * it leaves the lead's foot beside the middle, runs in the free strip under
 * the lead's level, comes down a lane that passes no card and enters the
 * member's head beside the tree's own line. `cards` is every card drawn.
 */
export function crossTeamPath(
  lead: Box,
  member: Box,
  cards: readonly Box[],
): PeerPath {
  const side = Math.sign(middle(member) - middle(lead)) || 1;
  const from = {
    x: middle(lead) + side * CROSS_SHIFT,
    y: lead.y + lead.height,
  };
  const to = { x: middle(member) - side * CROSS_SHIFT, y: member.y };
  const upper = from.y + CROSS_GUTTER;
  const lower = to.y - CROSS_GUTTER;
  const [top, bottom] = [Math.min(upper, lower), Math.max(upper, lower)];
  const passesCard = (x: number) =>
    cards.some(
      (card) =>
        x > card.x - CROSS_CLEAR &&
        x < card.x + card.width + CROSS_CLEAR &&
        card.y < bottom &&
        card.y + card.height > top,
    );
  const lanes = [
    to.x,
    from.x,
    ...cards
      .flatMap((card) => [
        card.x - CROSS_LANE,
        card.x + card.width + CROSS_LANE,
      ])
      .sort((a, b) => Math.abs(a - to.x) - Math.abs(b - to.x)),
  ];
  const lane = lanes.find((x) => !passesCard(x)) ?? to.x;
  return {
    path: squarePath([
      from,
      { x: from.x, y: upper },
      { x: lane, y: upper },
      { x: lane, y: lower },
      { x: to.x, y: lower },
      to,
    ]),
    labelX: round(lane),
    labelY: round((upper + lower) / 2),
  };
}
