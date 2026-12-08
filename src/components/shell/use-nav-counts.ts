"use client";

import { useEffect, useRef, useState } from "react";

import { listOpenIncidents } from "@/features/flows/incidents";
import {
  getPrivacyPosture,
  listPendingAwaits,
  type PrivacyPosture,
} from "@/lib/core/api";
import { listMissReports } from "@/lib/core/privacy-reports";

import type { CountKey } from "./nav-model";

export type NavCounts = Partial<Record<CountKey, number>>;

const MIN_REFRESH_MS = 15 * 1000;

function fieldCount(posture: PrivacyPosture) {
  return (
    (posture.fields_needing_clarification ?? 0) +
    (posture.fields_auto_approved_new ?? 0)
  );
}

/**
 * Open work from real endpoints. A source that fails shows no count; the
 * others stay. `refreshKey` is the moment to look again.
 */
export function useNavCounts(refreshKey: unknown): NavCounts {
  const [counts, setCounts] = useState<NavCounts>({});
  const lastRefresh = useRef(0);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const started = Date.now();
    if (started - lastRefresh.current < MIN_REFRESH_MS) return;
    lastRefresh.current = started;

    const set = (key: CountKey, value: number | undefined) => {
      if (mounted.current) {
        setCounts((current) => ({ ...current, [key]: value }));
      }
    };

    void listPendingAwaits()
      .then((result) => set("approvals", result.awaits.length))
      .catch(() => set("approvals", undefined));
    void getPrivacyPosture()
      .then((posture) => set("fields", fieldCount(posture)))
      .catch(() => set("fields", undefined));
    // ADR 0419 — workflows with an open incident; acknowledged ones still count.
    void listOpenIncidents()
      .then((incidents) => set("incidents", incidents.length))
      .catch(() => set("incidents", undefined));
    void listMissReports("open")
      .then((result) => set("reports", result.items.length))
      .catch(() => set("reports", undefined));
  }, [refreshKey]);

  return counts;
}
