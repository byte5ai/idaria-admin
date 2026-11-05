"use client";

import { useEffect, useRef } from "react";

/** A little longer than the transition of `--cone` in globals.css. */
const FADE_MS = 1800;
/** Idle motion: two slow waves, so the sway never visibly repeats. */
const SWAY_SWING = 7;
const SWAY_OPEN = 0.05;
const SMOKE_SPEED = 2.2;
/** Spring rate per second, slower than the content it moves with. */
const RATE = 2.4;

const VERTEX =
  "attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }";

const FRAGMENT = `precision highp float;
uniform float u_time;
uniform vec2 u_res;
uniform vec3 u_ground;
uniform vec3 u_light;
uniform float u_open;
uniform float u_glow;
uniform float u_shift;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hash(i + vec3(0.0, 1.0, 0.0)), hash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(hash(i + vec3(0.0, 0.0, 1.0)), hash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hash(i + vec3(0.0, 1.0, 1.0)), hash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5; float s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p *= 2.02; a *= 0.5; } return s; }
float cone(vec2 p) {
  if (p.y < 0.0) return 0.0;
  float k = p.y / 600.0;
  float l = 1040.0 - 570.0 * k; float r = 1130.0 - 230.0 * k;
  float c = (l + r) * 0.5 + u_shift * max(1.0 - k, 0.0); float h = (r - l) * 0.5;
  // The soft edge keeps its width, so a narrow beam does not turn hard.
  float edge = 0.835 * h * u_open;
  return 1.0 - smoothstep(edge - 0.285 * h, edge + 0.285 * h, abs(p.x - c));
}
vec2 px() { vec2 uv = gl_FragCoord.xy / u_res; return vec2(uv.x * 1440.0, (1.0 - uv.y) * 900.0); }
void main() {
  vec2 p = px();
  float t = u_time;
  vec2 axis = normalize(vec2(-400.0, 600.0)); vec2 perp = vec2(axis.y, -axis.x);
  vec2 q = p - vec2(1085.0, 0.0);
  float along = dot(q, axis); float across = dot(q, perp);
  float fog = fbm(vec3(p.x * 0.0032 + t * 0.012, p.y * 0.0048 - t * 0.02, t * 0.035));
  float rays = fbm(vec3(across * 0.018, along * 0.0011 - t * 0.04, t * 0.015));
  float fall = mix(1.1, 0.0, smoothstep(0.0, 1.0, clamp(p.y / 760.0, 0.0, 1.0)));
  float I = cone(p) * fall * (0.3 + 0.7 * smoothstep(0.3, 0.8, fog)) * (0.65 + 0.7 * rays);
  vec3 col = u_ground + u_light * I * 0.16;
  float gl = exp(-pow((p.x - 1085.0) / 150.0, 2.0) - pow((p.y + 10.0) / 70.0, 2.0)); col += u_light * gl * 0.2 * u_glow;
  col += (hash(vec3(gl_FragCoord.xy, t)) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`;

export function tokenColor(name: string): [number, number, number] | null {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  // The CSS build shortens values, so both hex lengths occur.
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value)?.[1];
  if (hex) {
    const full = hex.length === 3 ? hex.replace(/./g, "$&$&") : hex;
    return [
      parseInt(full.slice(0, 2), 16) / 255,
      parseInt(full.slice(2, 4), 16) / 255,
      parseInt(full.slice(4, 6), 16) / 255,
    ];
  }
  // A registered color in transition computes to one of these.
  const rgb = /^rgba?\(([\d.]+),? ([\d.]+),? ([\d.]+)/.exec(value);
  if (rgb)
    return [Number(rgb[1]) / 255, Number(rgb[2]) / 255, Number(rgb[3]) / 255];
  const srgb = /^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/.exec(value);
  return srgb ? [Number(srgb[1]), Number(srgb[2]), Number(srgb[3])] : null;
}

function compile(gl: WebGLRenderingContext) {
  const program = gl.createProgram();
  const attach = (type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) return;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  };
  attach(gl.VERTEX_SHADER, VERTEX);
  attach(gl.FRAGMENT_SHADER, FRAGMENT);
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

/**
 * The cone with moving haze, on top of the static `Cone`. Without WebGL the
 * canvas stays empty and the static cone carries the page alone. Ground and
 * light come from the tokens, so day and light temperature follow by themselves.
 */
export function ConeShader({
  glow = true,
  spread = 1,
  idle = false,
  aim,
  onCone,
}: {
  glow?: boolean;
  /** Width at the start, relative to the login cone. */
  spread?: number;
  /** Lets the cone sway and the smoke drift a little while nothing happens. */
  idle?: boolean;
  /** Picks the next place; `keep` asks to stay if the current one is fine. */
  aim?: (
    current: { open: number; swing: number },
    keep: boolean,
  ) => { open: number; swing: number };
  /** Reports the cone as it moves. */
  onCone?: (open: number, swing: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const gl = canvas?.getContext("webgl", { antialias: false, alpha: false });
    if (!canvas || !gl) return undefined;
    const program = compile(gl);
    if (!program) return undefined;

    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    const position = gl.getAttribLocation(program, "a");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const time = gl.getUniformLocation(program, "u_time");
    const resolution = gl.getUniformLocation(program, "u_res");
    const ground = gl.getUniformLocation(program, "u_ground");
    const light = gl.getUniformLocation(program, "u_light");
    const opening = gl.getUniformLocation(program, "u_open");
    const shift = gl.getUniformLocation(program, "u_shift");
    gl.uniform1f(gl.getUniformLocation(program, "u_glow"), glow ? 1 : 0);
    const beam = canvas.closest("[data-cone-beam]");

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const start = performance.now();
    let frame = 0;
    let open = spread;
    let openSpeed = 0;
    let openTarget = spread;
    let swing = 0;
    let swingSpeed = 0;
    let swingTarget = 0;
    let move = beam?.getAttribute("data-cone-move") ?? null;
    let check = beam?.getAttribute("data-cone-check") ?? null;
    let published = "";
    let fading = 0;
    let last = start;

    const draw = (now: number) => {
      const nextMove = beam?.getAttribute("data-cone-move") ?? null;
      const nextCheck = beam?.getAttribute("data-cone-check") ?? null;
      if ((nextMove !== move || nextCheck !== check) && aim) {
        const target = aim(
          { open: openTarget, swing: swingTarget },
          nextMove === move,
        );
        openTarget = target.open;
        swingTarget = target.swing;
      }
      move = nextMove;
      check = nextCheck;
      // Critically damped: it starts and ends without a jolt, also on reversal.
      const step = Math.min(now - last, 50) / 1000;
      const spring = (distance: number, velocity: number) =>
        (RATE * RATE * distance - 2 * RATE * velocity) * step;
      openSpeed += spring(openTarget - open, openSpeed);
      open += openSpeed * step;
      swingSpeed += spring(swingTarget - swing, swingSpeed);
      swing += swingSpeed * step;
      last = now;
      if (now < fading) {
        const faded = tokenColor("--cone");
        if (faded) gl.uniform3fv(light, faded);
      }
      const seconds = (now - start) / 1000;
      const swaySwing = idle
        ? SWAY_SWING *
          (Math.sin(seconds * 0.13) + Math.sin(seconds * 0.071 + 1))
        : 0;
      const swayOpen = idle
        ? SWAY_OPEN * (Math.sin(seconds * 0.09 + 2) + Math.sin(seconds * 0.053))
        : 0;
      const shownOpen = open + swayOpen;
      const shownSwing = swing + swaySwing;
      // Coarse on purpose: every report restyles the whole content area.
      const state = `${shownOpen.toFixed(2)}:${shownSwing.toFixed(0)}`;
      if (state !== published) {
        published = state;
        onCone?.(shownOpen, shownSwing);
      }
      gl.uniform1f(opening, shownOpen);
      gl.uniform1f(shift, shownSwing);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1f(time, seconds * (idle ? SMOKE_SPEED : 1) + 12);
      gl.uniform2f(resolution, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!motion.matches) frame = requestAnimationFrame(draw);
    };

    // One frame at a time: a lost id would outlive the cleanup.
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    };

    const syncColors = () => {
      const groundColor = tokenColor("--ground");
      const lightColor = tokenColor("--cone");
      if (groundColor) gl.uniform3fv(ground, groundColor);
      if (lightColor) gl.uniform3fv(light, lightColor);
      fading = performance.now() + FADE_MS;
      if (motion.matches) schedule();
    };

    syncColors();
    schedule();

    const observer = new MutationObserver(syncColors);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-light"],
    });
    const scheme = window.matchMedia("(prefers-color-scheme: dark)");
    scheme.addEventListener("change", syncColors);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      scheme.removeEventListener("change", syncColors);
    };
  }, [glow, spread, idle, aim, onCone]);

  return (
    <canvas
      ref={canvasRef}
      width="960"
      height="600"
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 h-full w-full"
    />
  );
}
