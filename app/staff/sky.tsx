"use client";

import { useEffect, useRef, useState } from "react";
import type { Scene } from "@/lib/cities";
import { lowest, type Ledge } from "@/lib/motion";
import type { Sky } from "@/lib/weather";

type Live = { flash: number; at: number }; // lightning, shared by the clouds and the rain
const cover: Record<Sky, number> = { clear: 0, some: 0.42, cloud: 0.72, fog: 0.5, rain: 0.78, storm: 1, snow: 0.8 };
const gloom: Record<Sky, number> = { clear: 0, some: 0, cloud: 0.15, fog: 0.15, rain: 0.3, storm: 0.7, snow: 0.2 };
const light: Record<Scene, [number[], number[]]> = { // sunlit side, shaded side
  day: [[0.98, 0.98, 1], [0.42, 0.47, 0.54]],
  evening: [[1, 0.7, 0.48], [0.27, 0.22, 0.31]],
  night: [[0.25, 0.29, 0.37], [0.05, 0.06, 0.09]],
};

const shader = `precision highp float;
uniform vec2 size; uniform float t, cover, gloom, fog, wind, flash, boltAt, sun, stars; uniform vec3 lit, shade;
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a*noise(p); p = mat2(1.6,1.2,-1.2,1.6)*p; a *= .5; } return v; }
float cloud(vec2 p){ vec2 drift = vec2(t*wind, t*.012);
  float warp = fbm(p*.9 + drift*.6);
  return fbm(p*1.25 + drift + warp*.9 + vec2(0., t*.008)); }
void main(){
  vec2 uv = gl_FragCoord.xy / size; float wide = size.x / size.y; float x = (uv.x - .5) * wide;
  float up = uv.y - .3;                       // the horizon of the photos
  vec3 col = vec3(0.); float a = 0.;
  if (up > 0.) {
    float far = 1. / (up + .22);              // clouds are a ceiling: smaller and flatter towards the horizon
    vec2 p = vec2(x * far * .8, far * 1.1);
    float d = cloud(p), edge = .74 - cover * .46;
    a = smoothstep(edge, edge + .26, d) * smoothstep(0., .16, up);
    float thick = cloud(p + vec2(.1, -.13));  // how much cloud stands between here and the sun
    float glow = clamp(.62 + (d - thick) * 3.4 - (d - edge) * .75, 0., 1.);
    col = mix(shade, lit, glow * (1. - gloom * .72));
    col += lit * pow(1. - abs(a - .35), 8.) * .12 * (1. - gloom);   // thin edges shine
    float reach = length(vec2(x - boltAt * wide, (uv.y - .8) * 1.6));
    col += vec3(.72, .78, 1.) * flash * (.25 + 1.5 * exp(-reach * 2.6)) * (.35 + d);
    a *= .94;
  }
  float veil = gloom * .34;                   // rain light: the whole scene dims
  col = mix(shade * .55, col, a); a = a + veil * (1. - a);
  if (fog > 0.) {
    float m = fbm(vec2(x * 1.3 + t * wind * 1.5, uv.y * 3.2 - t * .01)) * fog * smoothstep(1.05, .15, uv.y) * 1.25;
    m = clamp(m, 0., .85); col = mix(col, mix(shade, lit, .72), m); a = a + m * (1. - a);
  }
  if (stars > 0. && up > .12) {
    vec2 g = gl_FragCoord.xy / 9.; float h = hash(floor(g)); vec2 c = fract(g) - .5;
    float s = step(.972, h) * smoothstep(.3, .0, length(c)) * (.55 + .45 * sin(t * (1. + h * 2.) + h * 90.)) * smoothstep(.12, .4, up) * stars;
    col = mix(col, vec3(.92, .95, 1.), s * (1. - a)); a = a + s * (1. - a) * .9;
  }
  if (sun > 0.) {
    vec2 s = vec2(x - .22 * wide, uv.y - 1.04); float l = length(s), r = atan(s.y, s.x);
    float rays = .6 + .4 * noise(vec2(r * 9. + t * .05, t * .07));
    float g = sun * (exp(-l * 5.) * .75 + exp(-l * 1.7) * .3 * rays);
    col = mix(col, lit, g / max(a + g, .001)); a = min(1., a + g * (1. - a));
  }
  a = clamp(a + flash * .1, 0., 1.);
  gl_FragColor = vec4(min(col, 1.) * a, a);
}`;

/** The sky itself: clouds that form and drift, sun glare, stars, fog and lightning, worked out by the graphics chip. */
function air(canvas: HTMLCanvasElement, sky: Sky, scene: Scene, wind: number, live: Live, frozen: boolean) {
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false, powerPreference: "low-power" });
  if (!gl) return () => {}; // no graphics chip: the photo stays as it is
  const program = gl.createProgram()!;
  for (const [kind, source] of [[gl.VERTEX_SHADER, "attribute vec2 p; void main(){ gl_Position = vec4(p, 0, 1); }"], [gl.FRAGMENT_SHADER, shader]] as const) {
    const part = gl.createShader(kind)!;
    gl.shaderSource(part, source);
    gl.compileShader(part);
    gl.attachShader(program, part);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return () => {};
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(gl.getAttribLocation(program, "p"), 2, gl.FLOAT, false, 0, 0);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const open = sky === "clear" ? 1 : sky === "some" ? 0.6 : 0;
  for (const [name, value] of Object.entries({
    cover: cover[sky], gloom: gloom[sky], fog: sky === "fog" ? 1 : sky === "rain" || sky === "storm" ? 0.28 : sky === "snow" ? 0.4 : 0,
    wind: 0.012 + wind * 0.0012, sun: scene === "day" ? open * 0.75 : scene === "evening" ? open * 0.6 : 0, stars: scene === "night" ? open : 0,
  })) gl.uniform1f(at(name), value);
  gl.uniform3fv(at("lit"), light[scene][0]);
  gl.uniform3fv(at("shade"), light[scene][1]);
  const [t, flash, boltAt, size] = [at("t"), at("flash"), at("boltAt"), at("size")];
  const draw = (seconds: number) => {
    gl.uniform1f(t, seconds + 40);
    gl.uniform1f(flash, live.flash);
    gl.uniform1f(boltAt, live.at - 0.5);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  let frame = 0, last = 0;
  const resize = new ResizeObserver(() => {
    // clouds are soft, so a smaller picture stretched up looks the same and saves battery
    const scale = Math.min(0.75, 900 / canvas.clientWidth);
    canvas.width = canvas.clientWidth * scale;
    canvas.height = canvas.clientHeight * scale;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(size, canvas.width, canvas.height);
    draw(last / 1000);
  });
  resize.observe(canvas);
  const loop = (now: number) => {
    if (now - last > 30) { last = now; draw(now / 1000); } // about 30 pictures a second is plenty for clouds
    frame = requestAnimationFrame(loop);
  };
  if (!frozen) frame = requestAnimationFrame(loop);
  return () => { resize.disconnect(); cancelAnimationFrame(frame); };
}

/** A small picture reused for every drop or flake, which is far cheaper than drawing each one. */
function stamp(w: number, h: number, paint: (c: CanvasRenderingContext2D) => CanvasGradient) {
  const s = document.createElement("canvas");
  s.width = w; s.height = h;
  const c = s.getContext("2d")!;
  c.fillStyle = paint(c);
  c.fillRect(0, 0, w, h);
  return s;
}

type Bit = { x: number; y: number; z: number; sway: number };
type Line = { x1: number; y1: number; x2: number; y2: number; width: number; along: number };

/** One jagged path between two points, with a few thinner forks. `along` is how far down the bolt each line sits. */
function jagged(x1: number, y1: number, x2: number, y2: number, width: number, from = 0, to = 1): Line[] {
  let points = [[x1, y1], [x2, y2]];
  for (let bend = Math.hypot(x2 - x1, y2 - y1) * 0.11; points.length < (width > 1.5 ? 65 : 17); bend *= 0.54) // each pass bends every line a little less
    points = points.flatMap((p, i) => {
      if (i === 0) return [p];
      const [a, b] = points[i - 1];
      return [[(a + p[0]) / 2 + (Math.random() - 0.5) * bend, (b + p[1]) / 2 + (Math.random() - 0.5) * bend], p];
    });
  return points.slice(1).flatMap(([x, y], i) => {
    const along = from + ((to - from) * (i + 1)) / points.length;
    const line = { x1: points[i][0], y1: points[i][1], x2: x, y2: y, width: width * (1 - 0.55 * along), along };
    if (width < 1.5 || Math.random() > 0.11) return [line];
    const turn = Math.atan2(y2 - y1, x2 - x1) + (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.5), long = 70 + Math.random() * 170;
    return [line, ...jagged(x, y, x + Math.cos(turn) * long, y + Math.sin(turn) * long, width * 0.4, along, Math.min(1, along + 0.3))];
  });
}

/** Lightning from the logo across the whole screen, weaker all the way down. Thin and brief, and clicks pass through it. */
function thunder(live: Live) {
  const canvas = document.createElement("canvas");
  canvas.className = "bolt";
  canvas.setAttribute("aria-hidden", "true");
  document.body.append(canvas);
  const ctx = canvas.getContext("2d")!;
  let frame = 0, struck = 0, next = performance.now() + 1800, bolt: Line[] = [];
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    if (now > next) {
      const logo = document.querySelector(".logo .i")!.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio, 2);
      canvas.width = innerWidth * dpr;
      canvas.height = innerHeight * dpr;
      ctx.scale(dpr, dpr);
      ctx.lineCap = "round";
      bolt = jagged(logo.x + logo.width / 2, logo.bottom, innerWidth * (0.5 + Math.random() * 0.45), innerHeight + 20, 3.4);
      struck = now;
      next = now + 14000 + Math.random() * 16000;
      live.at = 0.1 + Math.random() * 0.25;
    }
    const age = (now - struck) / 1000;
    if (!bolt.length) return;
    // two pulses, well under three a second, which is safe for people sensitive to flashing
    live.flash = age > 1.4 ? 0 : Math.exp(-age * 8) * 0.85 + (age > 0.42 ? Math.exp(-(age - 0.42) * 4.5) : 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    if (age > 1.4) { bolt = []; return; }
    ctx.globalAlpha = live.flash * 0.07; // the whole room lights up a little
    ctx.fillStyle = "#b4c3ff";
    ctx.fillRect(0, 0, innerWidth, innerHeight);
    const reach = age / 0.14; // it runs down the screen instead of appearing all at once
    for (const [color, grow, alpha] of [["#8ea2ff", 10, 0.09], ["#b4c3ff", 4, 0.22], ["#f7f9ff", 1, 0.95]] as const) {
      ctx.strokeStyle = color;
      for (const line of bolt) {
        if (line.along > reach) continue;
        ctx.globalAlpha = alpha * Math.min(1, live.flash * 1.4) * (1 - 0.82 * line.along);
        ctx.lineWidth = line.width * grow;
        ctx.beginPath();
        ctx.moveTo(line.x1, line.y1);
        ctx.lineTo(line.x2, line.y2);
        ctx.stroke();
      }
    }
  };
  frame = requestAnimationFrame(loop);
  return () => { cancelAnimationFrame(frame); canvas.remove(); live.flash = 0; };
}

/** Rain, storm or snow in front of everything, kept quiet so the words behind stay easy to read. `z` is nearness: near bits are bigger and faster.
    It lands on the bottom edge of the lowest cards, and falls on out of sight through the gaps between them. */
function fall(kind: "rain" | "storm" | "snow", scene: Scene, wind: number, amount: number, live: Live, frozen: boolean) {
  const canvas = document.createElement("canvas");
  canvas.className = "bolt falling";
  canvas.setAttribute("aria-hidden", "true");
  document.body.append(canvas);
  const ctx = canvas.getContext("2d")!;
  const snow = kind === "snow";
  const lean = -Math.min(0.5, (kind === "storm" ? 0.16 : 0.04) + wind * (snow ? 0.004 : 0.006));
  const dim = scene === "night" ? 0.62 : scene === "evening" ? 0.8 : 1;
  // pale on dark pages, slate on light ones
  const [pale, slate] = [["#fff", "220 232 244"], ["#b9c9d8", "72 96 124"]].map(([flake, rain]) => snow
    ? stamp(32, 32, (c) => { const g = c.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, flake); g.addColorStop(0.35, flake); g.addColorStop(1, `rgb(${rain} / 0)`); return g; })
    : stamp(4, 64, (c) => { const g = c.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, `rgb(${rain} / 0)`); g.addColorStop(0.75, `rgb(${rain} / 0.7)`); g.addColorStop(1, `rgb(${rain})`); return g; }));
  let w = 0, h = 0, dpr = 1, frame = 0, last = 0;
  let bits: Bit[] = [];
  let landed: { x: number; y: number; z: number; age: number }[] = [];
  let ledges: Ledge[] = [], looked = 0; // measured from the top of the page, so scrolling does not move them
  const look = () => {
    looked = performance.now();
    ledges = lowest([...document.querySelectorAll(".panellinks .card")].filter((el) => !el.parentElement!.closest(".card")).map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0).map((r) => ({ left: r.left, right: r.right, top: r.top + scrollY, bottom: r.bottom + scrollY })));
  };

  const drop = (y: number): Bit =>
    ({ x: Math.random() * (w - lean * h), y, z: Math.random() ** 1.6, sway: Math.random() * 7 }); // most are far away
  const draw = (dt: number) => {
    if (performance.now() - looked > 500) look();
    const sprite = document.documentElement.classList.contains("light") ? slate : pale;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, lean * dpr, dpr, 0, 0); // everything falls along the wind
    bits.forEach((b, i) => {
      const before = b.y;
      b.y += (snow ? 24 + 66 * b.z : 430 + 430 * b.z) * dt;
      if (snow) b.sway += dt * (0.5 + b.z);
      const x = b.x + (snow ? Math.sin(b.sway) * (6 + 14 * b.z) : 0);
      const seen = x + lean * b.y;
      const ledge = ledges.find((l) => seen > l.left && seen < l.right && before <= l.bottom - scrollY && b.y > l.bottom - scrollY);
      if (ledge) landed.push({ x: seen, y: ledge.bottom, z: b.z, age: 0 });
      if (ledge || b.y > h + 40) {
        bits[i] = drop(-Math.random() * h * 0.25);
        return;
      }
      if (snow) {
        const size = 2.2 + 8 * b.z * b.z;
        ctx.globalAlpha = (0.4 + 0.55 * b.z) * dim;
        ctx.drawImage(sprite, x - size / 2, b.y - size / 2, size, size);
      } else {
        const long = 9 + 22 * b.z;
        ctx.globalAlpha = Math.min(1, (0.08 + 0.2 * b.z) * dim + live.flash * 0.1);
        ctx.drawImage(sprite, x, b.y - long, 0.7 + 0.9 * b.z, long);
      }
    });
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const life = snow ? 9 : 0.42;
    landed = landed.filter((s) => (s.age += dt) < life);
    ctx.strokeStyle = sprite === slate ? "#48607c" : "#eaf2fb";
    for (const s of landed) {
      const t = s.age / life, near = 0.45 + s.z;
      if (snow) { // gathers along the edge, then melts
        const size = 3 + 8 * s.z * s.z;
        ctx.globalAlpha = (1 - t) * 0.85 * dim;
        ctx.drawImage(sprite, s.x - size, s.y - scrollY - size * 0.5, size * 2, size * 0.8);
        continue;
      }
      ctx.globalAlpha = (1 - t) * 0.3 * dim;
      ctx.lineWidth = 1;
      ctx.beginPath(); // the splash spreads along the edge
      ctx.ellipse(s.x, s.y - scrollY, 1 + 10 * t * near, 0.5 + 3 * t * near, 0, Math.PI, 2 * Math.PI);
      ctx.stroke();
    }
  };
  const resize = new ResizeObserver(() => {
    w = canvas.clientWidth; h = canvas.clientHeight; dpr = Math.min(devicePixelRatio, 1.5);
    look();
    canvas.width = w * dpr; canvas.height = h * dpr;
    landed = [];
    bits = Array.from({ length: Math.min(220, (w * h) / (snow ? 3000 : [6500, 4200, 2800][amount - 1])) }, () => drop(Math.random() * h));
    draw(0);
  });
  resize.observe(canvas);
  const loop = (now: number) => {
    draw(Math.min((now - last) / 1000, 0.05));
    last = now;
    frame = requestAnimationFrame(loop);
  };
  if (!frozen) frame = requestAnimationFrame(loop);
  return () => {
    resize.disconnect();
    const end = () => { cancelAnimationFrame(frame); canvas.remove(); };
    canvas.animate({ opacity: [1, 0] }, { duration: 700, fill: "forwards" }).finished.then(end, end); // it eases off instead of stopping dead
  };
}

/** The shop's weather: the sky over the photo, and what falls from it over the whole screen. Purely decorative: the weather is also written in words beside it. */
export default function SkyView({ sky, scene, ...rest }: { sky: Sky | null; wind: number; amount: number; scene: Scene; paused: boolean }) {
  // the old weather stays and fades away while the new one fades in
  const [layers, setLayers] = useState([{ n: 0, sky, scene }]);
  const top = layers[layers.length - 1];
  if (top.sky !== sky || top.scene !== scene) setLayers([top, { n: top.n + 1, sky, scene }]);
  useEffect(() => {
    if (layers.length < 2) return;
    const clear = setTimeout(() => setLayers((all) => all.slice(-1)), 1400);
    return () => clearTimeout(clear);
  }, [layers]);
  return layers.map((l) => l.sky && <Layer key={l.n} {...rest} sky={l.sky} scene={l.scene} gone={l.n !== top.n} />);
}

function Layer({ sky, wind, amount, scene, paused, gone }: { sky: Sky; wind: number; amount: number; scene: Scene; paused: boolean; gone: boolean }) {
  const clouds = useRef<HTMLCanvasElement>(null);
  const live = useRef<Live>({ flash: 0, at: 0.5 });
  const frozen = () => paused || matchMedia("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => air(clouds.current!, sky, scene, wind, live.current, frozen()), [sky, scene, wind, paused]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (gone) return;
    const stops: (() => void)[] = [];
    if (sky === "rain" || sky === "storm" || sky === "snow") stops.push(fall(sky, scene, wind, amount, live.current, frozen()));
    if (sky === "storm" && !frozen()) stops.push(thunder(live.current));
    return () => stops.forEach((stop) => stop());
  }, [sky, scene, wind, amount, paused, gone]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={gone ? "weather gone" : "weather"} aria-hidden="true">
      <canvas ref={clouds} className="sky" />
    </div>
  );
}
