"use client";

import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useRef,
} from "react";

import { cn } from "@/lib/cn";

type TrackProps = {
  value: number;
  min: number;
  max: number;
  step: number;
  /** Fill starts here. Without it, the fill starts at `min`. */
  origin?: number;
  warn?: boolean;
  disabled?: boolean;
  onChange?: (value: number) => void;
  label: string;
  /** Spoken value, when the number alone says little. */
  valueText?: string;
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function SliderTrack({
  value,
  min,
  max,
  step,
  origin,
  warn,
  disabled,
  onChange,
  label,
  valueText,
}: TrackProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const percent = (input: number) => ((input - min) / (max - min)) * 100;
  const position = percent(value);
  const start = percent(origin ?? min);
  const fill: CSSProperties = {
    left: `${Math.min(start, position)}%`,
    width: `${Math.abs(position - start)}%`,
  };

  const commit = (next: number) => {
    const snapped = Math.round(next / step) * step;
    const bounded = clamp(snapped, min, max);
    if (bounded !== value) onChange?.(bounded);
  };

  const fromPointer = (event: PointerEvent<HTMLDivElement>) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    commit(min + ((event.clientX - rect.left) / rect.width) * (max - min));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const page = (max - min) / 10;
    const delta: Record<string, number> = {
      ArrowRight: step,
      ArrowUp: step,
      ArrowLeft: -step,
      ArrowDown: -step,
      PageUp: page,
      PageDown: -page,
    };
    if (event.key === "Home") commit(min);
    else if (event.key === "End") commit(max);
    else if (event.key in delta) commit(value + (delta[event.key] ?? 0));
    else return;
    event.preventDefault();
  };

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={valueText}
      aria-disabled={disabled || undefined}
      onKeyDown={disabled ? undefined : onKeyDown}
      onPointerDown={(event) => {
        if (disabled) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        fromPointer(event);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          fromPointer(event);
        }
      }}
      className={cn(
        "group relative h-18 touch-none rounded-small",
        disabled ? "cursor-default opacity-[.5]" : "cursor-pointer",
      )}
    >
      <div className="absolute top-8 right-0 left-0 h-2 bg-line-strong" />
      {origin !== undefined && (
        <div
          style={{ left: `${start}%` }}
          className="absolute top-4 h-10 w-1 bg-line-strong"
        />
      )}
      <div
        style={fill}
        className={cn(
          "absolute top-8 h-2",
          warn ? "bg-status-warning" : "bg-primary",
        )}
      />
      <div
        style={{ left: `calc(${position}% - 7px)` }}
        className={cn(
          "absolute top-2 h-14 w-14 rounded-small bg-lit group-focus-visible:ring-focus",
          warn
            ? "[border:1.5px_solid_var(--status-warning)]"
            : "[border:1.5px_solid_var(--ink)]",
        )}
      />
    </div>
  );
}

export type AxisSliderProps = {
  label: string;
  /** Left and right end of the axis. */
  low: ReactNode;
  high: ReactNode;
  value: number;
  onChange?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Neutral point. The fill runs from here to the value. */
  origin?: number;
  /** Conflict: the axis turns amber. */
  warn?: boolean;
  /** Beside the value, for example `<Status tone="warn" size={12}>`. */
  flag?: ReactNode;
  disabled?: boolean;
};

/** Character axis of an orchestrator, 0 to 100 with 50 as neutral. */
export function AxisSlider({
  label,
  low,
  high,
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  origin = 50,
  warn,
  flag,
  disabled,
}: AxisSliderProps) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-baseline justify-between gap-8">
        <span className="text-14 font-medium text-ink">{label}</span>
        <span className="inline-flex items-center gap-10">
          {flag}
          <span className="font-mono text-12 text-meta tabular-nums">
            {value}
          </span>
        </span>
      </div>
      <SliderTrack
        label={label}
        value={value}
        min={min}
        max={max}
        step={step}
        origin={origin}
        warn={warn}
        disabled={disabled}
        onChange={onChange}
      />
      <div className="flex justify-between">
        <span className="text-12 text-meta">{low}</span>
        <span className="text-12 text-meta">{high}</span>
      </div>
    </div>
  );
}

export type BeamSliderProps = {
  label: string;
  value: number;
  onChange?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  valueText?: string;
  disabled?: boolean;
};

/** Plain beam slider without a neutral point: limits, thresholds. */
export function BeamSlider({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  valueText,
  disabled,
}: BeamSliderProps) {
  return (
    <SliderTrack
      label={label}
      value={value}
      min={min}
      max={max}
      step={step}
      valueText={valueText}
      disabled={disabled}
      onChange={onChange}
    />
  );
}

export type AxisMeterProps = {
  label: ReactNode;
  value: number;
  max?: number;
  origin?: number;
  warn?: boolean;
};

/** Read-only axis in summaries, for example the character preview. */
export function AxisMeter({
  label,
  value,
  max = 100,
  origin = 50,
  warn,
}: AxisMeterProps) {
  const position = (value / max) * 100;
  const start = (origin / max) * 100;
  return (
    <div className="grid grid-cols-[100px_minmax(0,1fr)_28px] items-center gap-10">
      <span
        className={cn("text-13", warn ? "text-status-warning" : "text-text")}
      >
        {label}
      </span>
      <div className="relative box-content h-6 rounded-[3px] bg-line">
        <div
          style={{ left: `${start}%` }}
          className="absolute -top-2 h-10 w-1 bg-line-strong"
        />
        <div
          style={{
            left: `${Math.min(start, position)}%`,
            width: `${Math.abs(position - start)}%`,
          }}
          className={cn(
            "absolute box-content h-6 rounded-[3px]",
            warn ? "bg-status-warning" : "bg-primary",
          )}
        />
      </div>
      <span className="text-right font-mono text-12 text-meta">{value}</span>
    </div>
  );
}
