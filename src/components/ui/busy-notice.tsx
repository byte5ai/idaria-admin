import { ProgressBeam } from "./progress-beam";

/** A job without measurable progress: what runs, over the moving beam. */
export function BusyNotice({ label }: { label: string }) {
  return (
    <div
      role="status"
      className="flex flex-col gap-8 rounded-control border border-line px-14 py-10"
    >
      <span className="text-13 text-text">{label}</span>
      <ProgressBeam label={label} />
    </div>
  );
}
