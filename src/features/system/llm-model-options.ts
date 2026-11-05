import type { AdminProviderModel, ModelClass } from "@/lib/core/api";

/** Same order as the registry's class fallback. */
export const MODEL_CLASS_ORDER: readonly ModelClass[] = [
  "frontier",
  "balanced",
  "fast",
];

const CLASS_REF = /^class:(fast|balanced|frontier)$/;

export function isClassRef(
  ref: string | null | undefined,
): ref is `class:${ModelClass}` {
  return typeof ref === "string" && CLASS_REF.test(ref);
}

export type ClassOption = {
  value: `class:${ModelClass}`;
  cls: ModelClass;
  /** What the class resolves to; absent when the server did not say. */
  target?: string;
  /** The server said the stored class resolves to nothing. */
  unresolved?: true;
};

export type ModelOption = { value: string; label: string };

export type ModelSelect = {
  value: string;
  placeholder: boolean;
  classOptions: readonly ClassOption[];
  modelOptions: readonly ModelOption[];
  /** A stored value no list entry matches keeps its own option. */
  extraOption?: ModelOption;
};

function displayLabel(
  modelId: string | null | undefined,
  models: readonly AdminProviderModel[],
): string | undefined {
  if (modelId === null || modelId === undefined || modelId === "") {
    return undefined;
  }
  return models.find((model) => model.modelId === modelId)?.label ?? modelId;
}

/**
 * The stored value always has an option, and an explicit `null` resolution is
 * flagged rather than papered over with a class default that does not apply.
 */
export function buildModelSelect(input: {
  stored: string | null;
  resolvedModel?: string | null;
  models: readonly AdminProviderModel[];
  classDefaults?: Partial<Record<ModelClass, string>>;
}): ModelSelect {
  const { stored, resolvedModel, models, classDefaults } = input;
  const storedClass = isClassRef(stored)
    ? (stored.slice("class:".length) as ModelClass)
    : undefined;
  const served = new Set(models.map((model) => model.class));

  const classOptions: ClassOption[] = MODEL_CLASS_ORDER.filter(
    (cls) => served.has(cls) || cls === storedClass,
  ).map((cls) => {
    const isStored = cls === storedClass;
    if (isStored && resolvedModel === null) {
      return { value: `class:${cls}`, cls, unresolved: true };
    }
    const targetId =
      isStored && resolvedModel !== undefined
        ? resolvedModel
        : classDefaults?.[cls];
    const target = displayLabel(targetId, models);
    return target === undefined
      ? { value: `class:${cls}`, cls }
      : { value: `class:${cls}`, cls, target };
  });

  const modelOptions: ModelOption[] = models.map((model) => ({
    value: model.modelId,
    label: model.label,
  }));

  if (stored === null) {
    return { value: "", placeholder: true, classOptions, modelOptions };
  }
  const matches =
    storedClass !== undefined ||
    models.some((model) => model.modelId === stored);
  return matches
    ? { value: stored, placeholder: false, classOptions, modelOptions }
    : {
        value: stored,
        placeholder: false,
        classOptions,
        modelOptions,
        extraOption: { value: stored, label: stored },
      };
}
