import type { ReactNode } from "react";

/** Label and description beside a radio or checkbox. */
export function CheckText({
  label,
  description,
}: {
  label: ReactNode;
  description?: ReactNode;
}) {
  return (
    <span className="flex flex-col gap-2">
      <span className="text-14 text-ink">{label}</span>
      {description && (
        <span className="text-13 leading-[1.45] text-meta">{description}</span>
      )}
    </span>
  );
}
