import { cn } from "@/lib/cn";

export type ProgressBeamProps = {
  /** 0 to 100. Omit for the indeterminate beam. */
  value?: number;
  /** Accessible name. */
  label: string;
  className?: string;
};

/** Progress as a beam: a fine line from dark to `ink`. Replaces spinners. */
export function ProgressBeam({ value, label, className }: ProgressBeamProps) {
  const determinate = value !== undefined;
  const clamped = determinate ? Math.min(100, Math.max(0, value)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={determinate ? 0 : undefined}
      aria-valuemax={determinate ? 100 : undefined}
      aria-valuenow={determinate ? clamped : undefined}
      className={cn("relative h-2 w-full overflow-hidden bg-line", className)}
    >
      {determinate ? (
        <div
          style={{ width: `${clamped}%` }}
          className="h-full transition-[width] duration-450 ease-light bg-beam"
        />
      ) : (
        <div className="h-full w-1/4 animate-beam-sweep bg-beam" />
      )}
    </div>
  );
}
