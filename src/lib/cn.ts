export type ClassValue = string | false | null | undefined;

/** Joins class names and drops empty parts. Does not merge conflicting ones. */
export function cn(...parts: ClassValue[]): string {
  return parts.filter(Boolean).join(" ");
}
