"use client";

import { useCallback, useEffect, useRef } from "react";

import { Cone } from "@/components/ui";
import {
  aimCone,
  CONE_LEFT,
  CONE_SCALE,
  type ConeAim,
  publishCone,
  useConeEdges,
} from "@/components/ui/use-cone-light";
import { useExitPresence } from "@/components/ui/use-exit-presence";
import { ConeShader } from "@/features/entry/cone-shader";

import { DustField } from "./dust-field";
import {
  useLightCone,
  useParticles,
  useReducedEffects,
} from "./use-appearance";
import { useRoomParallax } from "./use-room-parallax";

/** Keep in step with the fade of `[data-cone-beam]` in globals.css. */
const FADE_MS = 700;

/** Below any width, so the dust sees no beam. */
const NO_LIGHT = { current: { open: -1, swing: 0 } };

/** The room behind the content. Surfaces stand in front of it, opaque. */
export function ContentCone() {
  const [reduced] = useReducedEffects();
  const [coneOn] = useLightCone();
  const [particlesOn] = useParticles();
  const present = useExitPresence(!reduced, FADE_MS);
  const lit = present && coneOn;
  const beam = useRef<HTMLDivElement>(null);
  useConeEdges(beam, lit);
  const room = useRoomParallax(beam, present && (coneOn || particlesOn));
  const cone = useRef({ open: 1.45, swing: 0 });
  const onCone = useCallback((open: number, swing: number) => {
    cone.current = { open, swing };
    const stage = beam.current?.parentElement;
    if (stage) publishCone(stage, open, swing);
  }, []);
  const aim = useCallback((current: ConeAim, keep: boolean) => {
    const stage = beam.current?.parentElement;
    return stage ? aimCone(stage, current, keep) : current;
  }, []);
  useEffect(() => {
    // The first page has no change to check the cone against.
    const timer = window.setTimeout(() => {
      if (beam.current) beam.current.dataset.coneCheck = "load";
    }, 800);
    return () => window.clearTimeout(timer);
  }, [lit]);
  if (!present || (!coneOn && !particlesOn)) return null;
  return (
    <div
      ref={beam}
      aria-hidden="true"
      data-cone-beam
      className="pointer-events-none absolute inset-0"
    >
      {lit && (
        <div
          className="absolute top-0 -scale-x-100"
          style={{
            left: CONE_LEFT,
            width: 1440 * CONE_SCALE,
            height: 900 * CONE_SCALE,
            translate: "var(--room-x, 0px) var(--room-y, 0px)",
          }}
        >
          <Cone variant="page" />
          <ConeShader
            glow={false}
            spread={1.45}
            idle
            aim={aim}
            onCone={onCone}
          />
        </div>
      )}
      {particlesOn && <DustField cone={lit ? cone : NO_LIGHT} room={room} />}
    </div>
  );
}
