"use client";

import { useTranslations } from "next-intl";

import {
  ALL_PERSONA_AXES,
  PERSONA_AXIS_NEUTRAL,
  type PersonaAxes,
  type PersonaAxisKey,
} from "@/lib/core/persona-types";

const SIZE = 240;
const PADDING = 24;
/** Room left and right for the axis labels. */
const GUTTER = 72;
const RINGS = [0.25, 0.5, 0.75, 1];

function point(index: number, radius: number) {
  const angle = -Math.PI / 2 + (2 * Math.PI * index) / ALL_PERSONA_AXES.length;
  const center = SIZE / 2;
  return {
    x: center + Math.cos(angle) * radius,
    y: center + Math.sin(angle) * radius,
  };
}

/** Read-only overview of all axes. Choosing a label jumps to the slider. */
export function PersonaRadar({
  axes,
  onAxis,
}: {
  axes: PersonaAxes;
  onAxis: (axis: PersonaAxisKey) => void;
}) {
  const t = useTranslations("builder.editor");
  const center = SIZE / 2;
  const radius = SIZE / 2 - PADDING;
  const shape = ALL_PERSONA_AXES.map((axis, index) => {
    const value = axes[axis] ?? PERSONA_AXIS_NEUTRAL;
    const { x, y } = point(index, radius * (value / 100));
    return `${x},${y}`;
  }).join(" ");

  return (
    <svg
      role="img"
      aria-label={t("persona.radar")}
      viewBox={`${-GUTTER} 0 ${SIZE + GUTTER * 2} ${SIZE}`}
      className="mx-auto h-auto w-full max-w-384 text-ink"
    >
      {RINGS.map((ring) => (
        <circle
          key={ring}
          cx={center}
          cy={center}
          r={radius * ring}
          fill="none"
          stroke="currentColor"
          strokeOpacity={0.14}
        />
      ))}
      {ALL_PERSONA_AXES.map((axis, index) => {
        const end = point(index, radius);
        const label = point(index, radius + 16);
        const anchor =
          Math.abs(label.x - center) < 8
            ? "middle"
            : label.x > center
              ? "start"
              : "end";
        return (
          <g key={axis}>
            <line
              x1={center}
              y1={center}
              x2={end.x}
              y2={end.y}
              stroke="currentColor"
              strokeOpacity={0.14}
            />
            <text
              x={label.x}
              y={label.y}
              role="button"
              tabIndex={0}
              fill="currentColor"
              fillOpacity={0.7}
              fontSize={10}
              textAnchor={anchor}
              dominantBaseline="middle"
              className="cursor-pointer"
              onClick={() => onAxis(axis)}
              onKeyDown={(event) => {
                if (event.key === "Enter") onAxis(axis);
              }}
            >
              {t(`persona_axis.${axis}.label`)}
            </text>
          </g>
        );
      })}
      <polygon
        points={shape}
        fill="currentColor"
        fillOpacity={0.1}
        stroke="currentColor"
        strokeWidth={1.5}
      />
    </svg>
  );
}
