"use client";

import { type RefObject, useEffect, useRef } from "react";

import { CONE_LEFT, CONE_SCALE } from "@/components/ui/use-cone-light";
import { tokenColor } from "@/features/entry/cone-shader";

const COUNT = 220;
/** Motes per axis beyond the edge, so none pops in. */
const BLEED = 120;
const COLOR_EVERY_MS = 200;
const MAX_PIXEL_RATIO = 1.5;
const DAY_GAIN = 2.2;
/** How far beside the beam the dust fades out, in the cone's own frame. */
const NEAR = 240;
/** Higher: more of the dust lies low, and less of it is stirred up high. */
const SETTLE = 2.6;
/** Sideways spread of a gust, against the height it lifts the dust. */
const SCATTER = 0.45;
/** How large the eddies in a gust turn at most, in px. */
const EDDY = 70;
/** The gust reaches the last mote after rising this far, in px. */
const LAG = 24;
/** How much faster than the content the air leaves. */
const AIR = 1.8;
/** Per second: how fast the air slows a cloud down again. */
const DRAG = 1.2;
/** It never stops rising, in px/s. */
const DRIFT = 60;
const VANISH_S = 3.5;
const GROW_S = 7;
/** Dust younger than this stays down: a page change sends two gusts. */
const LAUNCH_FROM = 0.25;
/** Every generation lies elsewhere, along the golden ratio. */
const GENERATIONS = 64;
const MAX_CLOUDS = 4;
const MAX_STEP_S = 0.05;

/** Dispatched on `[data-cone-beam]`: the content moves up and drags the air along. */
export const DUST_GUST = "dust-gust";
export type DustGust = {
  /** How fast the content moves at its fastest, in px/s. */
  speed: number;
};

/**
 * Motes in three dimensions. Each drifts through depth, so the same mote passes
 * through the focal plane: its circle of confusion grows out of focus while its
 * light spreads thinner, as through a real lens. Air lit by the cone shows them
 * brighter, and it thins out with distance from the beam. Without a cone there
 * is no beam to gather around, so the dust fills the width of the room evenly.
 * Most of it lies low, as if stirred up from the floor; rising, it speeds up
 * and thins out. A gust carries that layer up and out of the room, while a new
 * generation grows on the floor, mote by mote. `u_lift` is how far a generation
 * has risen, `u_fade` how much of it is there. In a gust no two motes fly alike:
 * light ones outrun heavy ones, nearer ones pass the far ones, and eddies shared
 * by neighbours turn them left and right on the way up.
 */
const VERTEX = `
attribute vec4 a_seed;
attribute float a_phase;
uniform float u_time;
uniform vec2 u_res;
uniform float u_ratio;
uniform float u_open;
uniform float u_swing;
uniform float u_left;
uniform vec2 u_scale;
uniform float u_mirror;
uniform float u_gain;
uniform vec2 u_room;
uniform float u_lift;
uniform float u_fade;
uniform float u_generation;
varying float v_alpha;
varying float v_blur;
float glow(vec2 p) {
  float y = max(p.y, 0.0) / u_scale.y;
  float k = y / 600.0;
  float x = (p.x - u_left) / u_scale.x;
  if (u_mirror > 0.5) x = 1440.0 - x;
  float l = 1040.0 - 570.0 * k;
  float r = 1130.0 - 230.0 * k;
  float c = (l + r) * 0.5 + u_swing * max(1.0 - k, 0.0);
  float h = (r - l) * 0.5;
  float edge = 0.835 * h * u_open;
  float away = abs(x - c);
  float inside = 1.0 - smoothstep(edge - 0.285 * h, edge + 0.285 * h, away);
  float fade = mix(1.0, 0.0, smoothstep(0.0, 1.0, clamp(y / 760.0, 0.0, 1.0)));
  if (u_open < 0.0) return 0.32;
  float near = 1.0 - smoothstep(edge, edge + ${NEAR}.0, away);
  // The light on the dust fades less than the beam: the dust lies down there.
  return (1.4 * inside + 0.32 * near * near) * mix(0.7, 1.0, fade);
}
void main() {
  float t = u_time;
  vec2 range = u_res + vec2(${BLEED * 2}.0);
  vec2 wind = vec2(-2.0 + 5.0 * cos(a_phase * 6.283), -3.0 - 6.0 * a_seed.w);
  vec2 sway = vec2(
    sin(t * (0.11 + a_seed.w * 0.13) + a_phase * 9.0),
    cos(t * (0.09 + a_seed.z * 0.1) + a_phase * 5.0)
  ) * (14.0 + 26.0 * a_seed.z);
  vec2 place = fract(a_seed.xy + u_generation * vec2(0.382, 0.618));
  vec2 drift = mod(place * range + wind * t, range);
  drift.y = range.y * (1.0 - pow(1.0 - drift.y / range.y, ${SETTLE}));
  float depth = mix(a_seed.z, 0.5 + 0.5 * sin(t * (0.05 + a_seed.w * 0.07) + a_phase * 6.283), 0.55);
  float speed = mix(0.45, 1.5, a_seed.w * a_seed.w) * mix(0.55, 1.45, depth);
  float blown = max(u_lift - fract(a_phase * 5.0) * ${LAG}.0, 0.0) * speed;
  vec2 at = drift / range;
  // A bend in the path, never a full circle: that reads as a carousel.
  float turn = 1.4 * (sin(at.x * 5.0 + blown * 0.0018) + cos(at.y * 4.0 - blown * 0.0014));
  float eddy = ${EDDY}.0 * (1.0 - exp(-blown / 500.0));
  vec2 gust = vec2((a_phase - 0.5) * ${SCATTER} * blown + cos(turn) * eddy, sin(turn) * eddy - blown);
  // Dust nearer to the lens slides further than the light behind it.
  vec2 p = drift - ${BLEED}.0 + sway + gust - u_room * mix(4.0, 16.0, depth);
  float blur = smoothstep(0.0, 1.0, abs(depth - 0.3) / 0.7);
  // Small even out of focus: large discs stop reading as dust.
  float size = mix(2.0, 24.0, pow(blur, 1.8));
  gl_Position = vec4(p / u_res * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
  gl_PointSize = size * u_ratio;
  // The same light over a larger disc: dimmer the further out of focus.
  float energy = clamp(pow(4.0 / size, 0.8), 0.1, 0.7);
  // A flake turning in the air catches the light now and then.
  float glint = 0.55 + 0.45 * sin(t * (0.4 + a_seed.w * 0.9) + a_phase * 40.0);
  // One by one, not all at once: each mote has its own moment to come or go.
  float moment = fract(a_phase * 17.0) * 0.7;
  float there = smoothstep(moment, moment + 0.3, u_fade);
  v_alpha = u_gain * energy * glint * glow(p) * there;
  v_blur = blur;
}`;

/** Even light across the mote, falling off near its edge. No rim: that reads as a bubble. */
const FRAGMENT = `
precision mediump float;
uniform vec3 u_light;
varying float v_alpha;
varying float v_blur;
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  float edge = mix(1.0, 0.45, v_blur);
  float alpha = (1.0 - smoothstep(1.0 - edge, 1.0, r)) * v_alpha;
  gl_FragColor = vec4(u_light * alpha, alpha);
}`;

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

const STILL = { current: { x: 0, y: 0 } };

/** One generation of dust: on the floor, or on its way out through the top. */
type Cloud = {
  generation: number;
  lift: number;
  rising: number;
  fade: number;
  flying: boolean;
};

const RESTING: Cloud = {
  generation: 0,
  lift: 0,
  rising: 0,
  fade: 0,
  flying: false,
};

/** Out-of-focus dust in the room behind the form or the content. */
export function DustField({
  cone,
  room = STILL,
  entry = false,
}: {
  /** Where the cone stands right now, for the light on the dust. */
  cone: RefObject<{ open: number; swing: number }>;
  /** Where the room stands against the pointer, from -1 to 1. */
  room?: RefObject<{ x: number; y: number }>;
  /** Around the login cone, which fills the frame unmirrored. */
  entry?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const gl = canvas?.getContext("webgl", {
      antialias: false,
      alpha: true,
      premultipliedAlpha: true,
    });
    if (!canvas || !gl) return undefined;
    const program = compile(gl);
    if (!program) return undefined;
    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);

    const data = new Float32Array(COUNT * 5);
    for (let index = 0; index < data.length; index += 1) {
      data[index] = Math.random();
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const seed = gl.getAttribLocation(program, "a_seed");
    const phase = gl.getAttribLocation(program, "a_phase");
    gl.enableVertexAttribArray(seed);
    gl.vertexAttribPointer(seed, 4, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(phase);
    gl.vertexAttribPointer(phase, 1, gl.FLOAT, false, 20, 16);

    const uniform = (name: string) => gl.getUniformLocation(program, name);
    const time = uniform("u_time");
    const resolution = uniform("u_res");
    const ratio = uniform("u_ratio");
    const open = uniform("u_open");
    const swing = uniform("u_swing");
    const light = uniform("u_light");
    const gain = uniform("u_gain");
    const parallax = uniform("u_room");
    const scale = uniform("u_scale");
    const lifted = uniform("u_lift");
    const faded = uniform("u_fade");
    const generation = uniform("u_generation");
    gl.uniform1f(uniform("u_left"), entry ? 0 : CONE_LEFT);
    gl.uniform1f(uniform("u_mirror"), entry ? 0 : 1);

    const resize = () => {
      const pixels = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
      const { clientWidth: width, clientHeight: height } = canvas;
      canvas.width = width * pixels;
      canvas.height = height * pixels;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(resolution, width, height);
      gl.uniform1f(ratio, pixels);
      if (entry) gl.uniform2f(scale, width / 1440, height / 900);
      else gl.uniform2f(scale, CONE_SCALE, CONE_SCALE);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const start = performance.now();
    let frame = 0;
    let colored = 0;
    let clouds: Cloud[] = [{ ...RESTING, fade: 1 }];
    let born = 0;
    let last = 0;

    const onGust = (event: Event) => {
      const { speed } = (event as CustomEvent<DustGust>).detail;
      const ground = clouds[clouds.length - 1];
      if (ground.fade >= LAUNCH_FROM) {
        ground.flying = true;
        born = (born + 1) % GENERATIONS;
        clouds = [...clouds, { ...RESTING, generation: born }].slice(
          -MAX_CLOUDS,
        );
      }
      // All at once, in the moment the content moves: the air has no run-up.
      clouds.forEach((cloud) => {
        if (cloud.flying) cloud.rising += speed * AIR;
      });
    };
    const beam = canvas.closest("[data-cone-beam]");
    beam?.addEventListener(DUST_GUST, onGust);

    const moveClouds = (now: number) => {
      const elapsed = last ? Math.min((now - last) / 1000, MAX_STEP_S) : 0;
      last = now;
      clouds.forEach((cloud) => {
        if (!cloud.flying) {
          cloud.fade = Math.min(cloud.fade + elapsed / GROW_S, 1);
          return;
        }
        cloud.rising += DRAG * (DRIFT - cloud.rising) * elapsed;
        cloud.lift += cloud.rising * elapsed;
        cloud.fade -= elapsed / VANISH_S;
      });
      clouds = clouds.filter((cloud) => cloud.fade > 0 || !cloud.flying);
    };

    const draw = (now: number) => {
      if (now >= colored) {
        colored = now + COLOR_EVERY_MS;
        // By day tinted light would darken the pale room: the dust goes white.
        const ground = tokenColor("--ground");
        const day = ground ? ground[0] > 0.5 : false;
        const color = tokenColor(day ? "--lit" : "--cone");
        if (color) gl.uniform3fv(light, color);
        gl.uniform1f(gain, day ? DAY_GAIN : 1);
      }
      // A head start, so the room is not empty of moves in the first seconds.
      gl.uniform1f(time, (now - start) / 1000 + 600);
      gl.uniform1f(open, cone.current.open);
      gl.uniform1f(swing, cone.current.swing);
      gl.uniform2f(parallax, room.current.x, room.current.y);
      moveClouds(now);
      gl.clear(gl.COLOR_BUFFER_BIT);
      clouds.forEach((cloud) => {
        gl.uniform1f(lifted, cloud.lift);
        gl.uniform1f(faded, cloud.fade);
        gl.uniform1f(generation, cloud.generation);
        gl.drawArrays(gl.POINTS, 0, COUNT);
      });
      if (!motion.matches) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      beam?.removeEventListener(DUST_GUST, onGust);
    };
  }, [cone, room, entry]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 h-full w-full"
    />
  );
}
