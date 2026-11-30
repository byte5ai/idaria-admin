import type {
  AdminSkillDto,
  SkillLifecycleStatus,
  SkillPromotionTarget,
} from "@/lib/core/admin-skills";

export type PromotionKind = SkillPromotionTarget["kind"];

/** The request body target for a typed id, or `null` while the id is empty. */
export function promotionTarget(
  kind: PromotionKind,
  reference: string,
): SkillPromotionTarget | null {
  const id = reference.trim();
  if (id === "") return null;
  return kind === "group"
    ? { kind: "group", groupRef: id }
    : { kind: "org", orgId: id };
}

export type NotPromotableReason = "unowned" | "status";

/** Why the server does not offer a promotion, for the hint in the row. */
export function notPromotableReason(skill: AdminSkillDto): NotPromotableReason {
  return skill.owner_scope === null ? "unowned" : "status";
}

const KNOWN_STATUS: ReadonlySet<string> = new Set<SkillLifecycleStatus>([
  "draft",
  "reviewed",
  "published",
  "archived",
]);

/** A status a newer server sends shows as its raw value. */
export function isKnownStatus(status: string): status is SkillLifecycleStatus {
  return KNOWN_STATUS.has(status);
}
