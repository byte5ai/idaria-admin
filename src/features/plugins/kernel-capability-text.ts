"use client";

import { useTranslations } from "next-intl";

import type { PluginGrantsView } from "@/lib/core/api";

import {
  kernelCapabilityDetail,
  kernelCapabilityKey,
} from "./kernel-capability-grants";

export interface KernelCapabilityText {
  name: string;
  /** What granting it lets the plugin do, plainly. */
  body: string;
  tools: string[];
}

/**
 * Name and risk text of a kernel capability. A known id gets the catalogue's
 * text; an unknown one the kernel's English name and a generic sentence.
 */
export function useKernelCapabilityText(): (
  view: PluginGrantsView,
  id: string,
) => KernelCapabilityText {
  const t = useTranslations("plugins");
  return (view, id) => {
    const detail = kernelCapabilityDetail(view, id);
    const key = kernelCapabilityKey(id);
    return {
      name: key ? t(`kernel_capability.name.${key}`) : detail.name,
      body: t(`kernel_capability.body.${key ?? "generic"}`),
      tools: detail.tools,
    };
  };
}
