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

/**
 * Motes in three dimensions. Each drifts through depth, so the same mote passes
 * through the focal plane: its circle of confusion grows out of focus while its
 * light spreads thinner, as through a real lens. Air lit by the cone shows them
 * brighter, and it thins out with distance from the beam. Without a cone there
 * is no beam to gather around, so the dust fills the width of the room evenly.
 * Most of it lies low, as if stirred up from the floor; rising, it speeds up
 * and thins out.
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
  vec2 drift = mod(a_seed.xy * range + wind * t, range);
  drift.y = range.y * (1.0 - pow(1.0 - drift.y / range.y, ${SETTLE}));
  float depth = mix(a_seed.z, 0.5 + 0.5 * sin(t * (0.05 + a_seed.w * 0.07) + a_phase * 6.283), 0.55);
  // Dust nearer to the lens slides further than the light behind it.
  vec2 p = drift - ${BLEED}.0 + sway - u_room * mix(4.0, 16.0, depth);
  float blur = smoothstep(0.0, 1.0, abs(depth - 0.3) / 0.7);
  // Small even out of focus: large discs stop reading as dust.
  float size = mix(2.0, 24.0, pow(blur, 1.8));
  gl_Position = vec4(p / u_res * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
  gl_PointSize = size * u_ratio;
  // The same light over a larger disc: dimmer the further out of focus.
  float energy = clamp(pow(4.0 / size, 0.8), 0.1, 0.7);
  // A flake turning in the air catches the light now and then.
  float glint = 0.55 + 0.45 * sin(t * (0.4 + a_seed.w * 0.9) + a_phase * 40.0);
  v_alpha = u_gain * energy * glint * glow(p);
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
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.POINTS, 0, COUNT);
      if (!motion.matches) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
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
