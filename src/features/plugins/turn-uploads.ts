/** Media types as people know them. */
const TYPE_NAMES: Record<string, string> = {
  "application/pdf": "PDF",
  "image/jpeg": "JPEG",
  "image/png": "PNG",
  "image/gif": "GIF",
  "image/heic": "HEIC",
};

/**
 * ADR-0415 — the file types a plugin reads from uploads, by name ("PDF,
 * JPEG"); a type without a name as it came.
 */
export function uploadTypesText(mediaTypes: readonly string[]): string {
  return [
    ...new Set(
      mediaTypes.map((type) =>
        Object.hasOwn(TYPE_NAMES, type) ? TYPE_NAMES[type]! : type,
      ),
    ),
  ].join(", ");
}
