/** Appends a page, dropping entries an earlier page already delivered. */
export function mergePage<T extends { id: string }>(
  previous: readonly T[],
  next: readonly T[],
): T[] {
  const seen = new Set(previous.map((item) => item.id));
  return [...previous, ...next.filter((item) => !seen.has(item.id))];
}
