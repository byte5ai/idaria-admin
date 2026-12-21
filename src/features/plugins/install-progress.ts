import type { StepState } from "@/components/ui/wizard-steps";

export type PackageState = "local" | "unverified" | "verified";

type InstallPhase =
  | {
      kind:
        | "creating"
        | "confirm"
        | "form"
        | "submitting"
        | "permissions"
        | "success";
    }
  | { kind: "error"; activation?: unknown };

const steps = ["fetch", "configure", "validate", "activate", "grant"] as const;

function currentStep(pkg: PackageState, phase: InstallPhase) {
  if (pkg === "unverified") return "fetch";
  if (phase.kind === "submitting") return "validate";
  if (phase.kind === "error" && phase.activation) return "activate";
  if (phase.kind === "permissions") return "grant";
  if (phase.kind === "success") return null;
  return "configure";
}

export function installProgress(pkg: PackageState, phase: InstallPhase) {
  const current = currentStep(pkg, phase);
  const position = current === null ? steps.length : steps.indexOf(current);

  return steps.flatMap((name, index) => {
    if (name === "fetch" && pkg === "local") return [];
    const state: StepState =
      index < position
        ? "done"
        : index > position
          ? "pending"
          : phase.kind === "error"
            ? "failed"
            : "current";
    return [{ name, state }];
  });
}
