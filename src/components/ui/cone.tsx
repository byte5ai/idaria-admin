"use client";

import { useId } from "react";

const VARIANT = {
  page: {
    viewBox: "0 0 1440 900",
    points: "1040,0 1130,0 900,600 470,600",
    fade: 600,
  },
  tall: {
    viewBox: "0 0 1440 1000",
    points: "1040,0 1130,0 900,667 470,667",
    fade: 667,
  },
  panel: {
    viewBox: "0 0 640 560",
    points: "462,0 502,0 400,373 209,373",
    fade: 373,
  },
};

/**
 * The cone carries a statement: login, first setup, empty areas, and the room
 * behind the content. Opaque surfaces stand in front of it. Needs a `relative`
 * parent; the content above it needs `relative` too.
 */
export function Cone({ variant = "page" }: { variant?: keyof typeof VARIANT }) {
  const id = useId();
  const { viewBox, points, fade } = VARIANT[variant];
  return (
    <svg
      aria-hidden="true"
      width="100%"
      height="100%"
      viewBox={viewBox}
      preserveAspectRatio="none"
      className="pointer-events-none absolute top-0 left-0 h-full w-full"
    >
      <defs>
        <linearGradient
          id={`${id}g`}
          x1="0"
          y1="0"
          x2="0"
          y2={fade}
          gradientUnits="userSpaceOnUse"
        >
          <stop
            offset="0"
            stopColor="var(--cone)"
            stopOpacity="var(--opacity-cone-top)"
          />
          <stop offset=".8" stopColor="var(--cone)" stopOpacity="0.03" />
          <stop offset="1" stopColor="var(--cone)" stopOpacity="0" />
        </linearGradient>
        <filter id={`${id}f`} x="-30%" y="-10%" width="160%" height="120%">
          <feGaussianBlur stdDeviation="22" />
        </filter>
      </defs>
      <polygon points={points} fill={`url(#${id}g)`} filter={`url(#${id}f)`} />
    </svg>
  );
}
