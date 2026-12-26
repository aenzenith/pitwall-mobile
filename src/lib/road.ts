// The phone's night road: the desktop's own scene, painter and speed tunnel (src/pw/lib/night), set
// into an upright screen and laid under everything the app shows. It is the ground the HUD kit draws
// its glass over, so this file is the kit's host too: it takes the place the kit's own bare window
// (`@pw/lib/hud/bare`) had, and keeps its rule that without WebGL 2 the kit's CSS glass stands over a
// plain ground.
//
// What is on it comes from the Mac's view alone (`feed`), and how it is looked at from the page on
// top (`look`). It moves only where it is looked at: on the Overview, at 60 frames a second at most
// while nothing but its own flow moves, at the screen's rate under a finger, and it comes to a stand
// once the phone was left alone for a while. Under every other page it stands, and there its picture
// is kept: the kit's lights are drawn over the same texture, never over a road painted again.

import { ref } from "vue";
import { KIT } from "@pw/lib/hud/kit";
import type { HudScene } from "@pw/lib/hud/types";
import { ground, laneSpan } from "@pw/lib/night/layout";
import { DAY, dryStretch, headAt, KP, laneX, minutes, NIGHT, paint, zOf, type Look, type Road, type RoadAgent, type RoadLane } from "@pw/lib/night/paint";
import { Scene, type Frame } from "@pw/lib/night/scene";
import { busy, NORMAL, share, tunnel, working } from "@pw/lib/night/tunnel";
import type { Agent } from "@pw/lib/types";

/* ---------- what is on the road ---------- */

/** A light on the road: what waits on the user, or an agent at work. `red`: a CI run that failed. */
export type Light = { id: string; lane: number; state: "permission" | "asking" | "finished" | "working" | "red"; agent: Agent; since: number; bg?: boolean };
export type Lane = { key: string; name: string; serving: RoadLane["serving"] };
export type Coming = { agent: Agent; at: number };
export type Gate = { lane: number; at: number };

const HOURS = 4;
/** Where a red run's gate stands, a little before now (its own moment isn't in the Mac's view). */
const RED_Z = 5 * KP;
const TAN = Math.tan(0.87 / 2);

let lights: Light[] = [];
const chosen = new Map<string, number>();
let refills: Coming[] = [];
let gate: Gate | null = null;
let made: Road = { lanes: [], gates: [], gantries: [], arches: [], dries: [], parked: [], line: [] };

/** What the Mac shows now, as the road draws it. Nothing (`lost`) leaves an empty road that stands. */
export function feed(next: { lanes: Lane[]; lights: Light[]; refills: Coming[]; gate: Gate | null }): void {
  lights = next.lights;
  refills = next.refills;
  gate = next.gate;
  for (const id of [...chosen.keys()]) if (!lights.some((each) => each.id === id)) chosen.delete(id);
  made = {
    lanes: next.lanes.map((lane, at) => ({
      path: lane.key,
      name: lane.name,
      serving: lane.serving,
      crashedAt: null,
      tabs: [],
      review: null,
      reviews: 0,
      past: [],
      agents: lights
        .filter((each) => each.lane === at && each.state !== "red")
        .map((each): RoadAgent => ({ key: each.id, session: each.id, agent: each.agent, state: each.state as RoadAgent["state"], since: minutes(each.since), tool: null, helpers: 0, bg: each.bg ? { kind: "shell", since: minutes(each.since) } : null })),
    })),
    gates: lights
      .filter((each) => each.state === "red")
      .map((each) => ({ key: each.id, lap: each.id, lane: each.lane, at: minutes(each.since), name: "", running: false, ci: { state: "failed" as const, steps: ["ok", "ok", "failed", "off"].map((s) => ({ s })), head: "", sub: "" } })),
    gantries: [],
    arches: refills.map((each) => ({ agent: each.agent, at: minutes(each.at), cards: 0, schedulable: true })),
    dries: [],
    parked: [],
    line: [],
  };
  if (gate) made.gates.push({ key: "lap", lap: "lap", lane: gate.lane, at: minutes(gate.at), name: "", running: false });
  if (next.lanes.length) flyIn();
  changed = true;
  stir(1000);
}

/* ---------- how it is looked at ---------- */

/** The camera: the horizon at `horizon` of the screen's height, now at `near`, `wide` of the road's
 * own units across the screen there, `side` its place across; `light` how much of it shows (the rest
 * is dim), and `foot` how far down it does: words are read on what is under that. */
export type View = { horizon: number; near: number; wide: number; light: number; side: number; foot: number };
/** Under a page that isn't the Overview: far, dim and still. */
const BEHIND: View = { horizon: 0.3, near: 0.8, wide: 6.4, light: 0.2, side: 0, foot: 1 };
const cam: View = { ...BEHIND };
let want: View = { ...BEHIND };
let focus: string | null = null;
/** The whole road fills this share of the screen, however many lanes it has: none is cut off. */
let fit: number | null = null;
/** The lane the camera leans to, or two of them and how far it is between; `pull`: how much of the way. */
export type Toward = { from: string; to: string; at: number; pull: number };
let toward: Toward | null = null;
/** The road moves: the Overview, and a project's own lane. */
let shown = false;
let still = false;
/** The deck's cards in their order, and where it stands between two of them. */
let order: string[] = [];
let pos = 0;

/** Looks at the road as the page on top asks; `focus` is the lane a project's page stands on,
 * `moves` whether the road flows there, `fit` and `toward` where the lanes themselves say how wide it
 * is and where the camera leans. */
export function look(view: Partial<View>, options: { focus?: string | null; moves?: boolean; fit?: number; toward?: Toward | null } = {}): void {
  want = { ...BEHIND, ...view };
  focus = options.focus ?? null;
  fit = options.fit ?? null;
  toward = options.toward ?? null;
  follow();
  shown = options.moves ?? false;
  if (!settledOnce) Object.assign(cam, want);
  wake();
}
/** The lanes as they will stand: the camera goes there while they are still on their way. */
function follow(): void {
  if (!made.lanes.length) return;
  if (fit !== null) want.wide = (laneSpan(made, made.lanes.length - 1, true)[1] - laneSpan(made, 0, true)[0]) / fit;
  if (toward) {
    const mid = (key: string): number => {
      const lane = laneOf(key);
      const span = laneSpan(made, lane, true);
      return lane < 0 ? 0 : (span[0] + span[1]) / 2;
    };
    const a = mid(toward.from);
    want.side = (a + (mid(toward.to) - a) * toward.at) * toward.pull;
  }
}
/** How far the Overview is off the screen in a swipe between the dock's pages: the camera is that much
 * on its way to the ground's own place, under the finger. */
let off = 0;
export function aside(share: number): void {
  if (share === off) return;
  off = share;
  stir(200);
}
/** Under a page the road is only the ground. */
export const behind = (): void => look(BEHIND);
/** Which card the deck shows, between two while it is swiped: that one's light stands tall. */
export function select(ids: string[], at: number): void {
  order = ids;
  pos = at;
  stir(400);
}
/** Less motion (Settings, or the system's own word): the road stands. */
export function setStill(on: boolean): void {
  still = on;
  changed = true;
  wake();
}

/** Runs after each frame of the road, for the words laid over it. */
let framed: (() => void) | null = null;
export function onFrame(fn: (() => void) | null): void {
  framed = fn;
  if (fn) stir(300);
}
/** The camera is down: the road's words may come. */
export const landed = ref(false);

/** A point of the road on the screen; null behind the camera or with no road. */
function spot(x: number, y: number, z: number): [number, number] | null {
  const at = stage?.scene.project(x, y, z);
  return at ? [at[0], at[1]] : null;
}
/** Where a light stands on the screen, `up` over the road. */
export function lightAt(id: string, up = 0.13): [number, number] | null {
  const light = lights.find((each) => each.id === id);
  if (!light || !stage || !made.lanes[light.lane]) return null;
  if (light.state === "red") return spot(laneX(made, light.lane), up, RED_Z);
  const head = headAt(made, light.lane, id);
  return spot(head[0], up, head[2]);
}
/** How much a light is the chosen one (0 to 1). */
export const chosenAt = (id: string): number => chosen.get(id) ?? 0;
/** The top of a refill's arch, and of the next lap's gate. */
export const archAt = (at: number): [number, number] | null => spot(0, 2.6, zOf(looked(), minutes(at)));
export const gateAt = (): [number, number] | null => (gate && made.lanes[gate.lane] ? spot(laneX(made, gate.lane), 1.05, zOf(looked(), minutes(gate.at))) : null);
/** The middle of a lane at now. */
export const laneAt = (key: string, up = 0.62): [number, number] | null => {
  const lane = laneOf(key);
  return lane < 0 ? null : spot(laneX(made, lane), up, 0);
};

/* ---------- drawing ---------- */

const QUAD = `#version 300 es
in vec2 q; out vec2 v; void main(){ v=q; gl_Position=vec4(q*2.-1.,0.,1.); }`;
/** The kept road, dimmed as the page on top asks, its foot always dim enough to read words on. */
const LAY = `#version 300 es
precision highp float; uniform sampler2D road; uniform float light, tall, day, foot; in vec2 v; out vec4 o;
void main(){ vec3 bg=mix(vec3(.022,.028,.039),vec3(.885,.892,.905),day); float y=(1.-v.y)*tall;
 float a=1.-light*(1.-smoothstep(foot*tall-mix(172.,128.,day),foot*tall-mix(92.,84.,day),y));
 o=vec4(mix(texture(road,v).rgb,bg,a),1.); }`;

/** How sharp the road is painted, in pixels to a CSS one: it goes down by itself on a phone that
 * can't keep its pace, and the glass and the words over it stay as sharp as they were. */
const SHARP = [2, 1.6, 1.25, 1] as const;
const SHARP_KEY = "pitwall.road";

class Stage implements HudScene {
  readonly gl: WebGL2RenderingContext;
  w = 1;
  h = 1;
  scale = 1;
  depthTest = false;
  frame: Frame | null = null;
  readonly pool = new Float32Array(32);
  private nightly: Scene | null = null;
  private daily: Scene | null = null;
  private readonly program: WebGLProgram;
  private readonly quad: WebGLVertexArrayObject;
  private readonly at: Record<"light" | "tall" | "day" | "foot" | "road", WebGLUniformLocation | null>;
  private readonly texture: WebGLTexture;
  private readonly target: WebGLFramebuffer;
  private tw = 0;
  private th = 0;

  /** Throws when the phone gives no WebGL 2: the CSS glass then. */
  constructor(private readonly canvas: HTMLCanvasElement) {
    const first = new Scene(canvas, this.day);
    if (this.day) this.daily = first;
    else this.nightly = first;
    // The scene's own canvas is the texture: its sizes are never the page's canvas's.
    loose(first);
    const gl = (this.gl = first.gl);
    const program = (this.program = gl.createProgram()!);
    for (const [type, source] of [[gl.VERTEX_SHADER, QUAD], [gl.FRAGMENT_SHADER, LAY]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.bindAttribLocation(program, 0, "q");
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("road: no program");
    this.at = { light: gl.getUniformLocation(program, "light"), tall: gl.getUniformLocation(program, "tall"), day: gl.getUniformLocation(program, "day"), foot: gl.getUniformLocation(program, "foot"), road: gl.getUniformLocation(program, "road") };
    this.quad = gl.createVertexArray()!;
    gl.bindVertexArray(this.quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.texture = gl.createTexture()!;
    this.target = gl.createFramebuffer()!;
  }

  get day(): boolean {
    return document.documentElement.dataset.theme === "light";
  }

  /** The night's scene or the day's, each made the first time it is needed. */
  get scene(): Scene {
    const have = this.day ? this.daily : this.nightly;
    if (have) return have;
    const scene = loose(new Scene(this.canvas, this.day));
    if (this.day) this.daily = scene;
    else this.nightly = scene;
    return scene;
  }

  resize(): void {
    this.w = Math.max(1, window.innerWidth);
    this.h = Math.max(1, window.innerHeight);
    this.scale = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.round(this.w * this.scale);
    const height = Math.round(this.h * this.scale);
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
  }

  /** The road painted into its texture. */
  render(frame: Frame, sharp: number): void {
    const gl = this.gl;
    const width = Math.max(1, Math.round(this.w * sharp));
    const height = Math.max(1, Math.round(this.h * sharp));
    if (this.tw !== width || this.th !== height) {
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, key, value);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texture, 0);
      this.tw = width;
      this.th = height;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.DEPTH_TEST);
    gl.viewport(0, 0, width, height);
    this.scene.draw(frame, { width, height, scale: sharp });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** The kept road under the glass: on the canvas, or on the kit's own small copy (`into`). */
  draw(_frame: unknown, into?: { width: number; height: number; scale: number }): void {
    const gl = this.gl;
    if (!into) gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, into?.width ?? this.canvas.width, into?.height ?? this.canvas.height);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    if (!into) gl.disable(gl.SCISSOR_TEST);
    gl.colorMask(true, true, true, true);
    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.uniform1i(this.at.road, 0);
    gl.uniform1f(this.at.light, this.frame ? cam.light : 0);
    gl.uniform1f(this.at.tall, this.h);
    gl.uniform1f(this.at.day, this.day ? 1 : 0);
    gl.uniform1f(this.at.foot, cam.foot);
    gl.bindVertexArray(this.quad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }
}
/** A scene that sizes a canvas of its own making: the road's is a texture. */
function loose(scene: Scene): Scene {
  (scene as unknown as { canvas: { width: number; height: number } }).canvas = { width: 1, height: 1 };
  return scene;
}

/* ---------- the loop ---------- */

let stage: Stage | null = null;
let raf = 0;
let nap = 0;
let last = 0;
let drawn = 0;
let changed = true;
/** Something of the page's moves until then: the screen's own rate. */
let quickTill = 0;
/** The last touch, and how long the road goes on without one. */
let touched = performance.now();
const ALONE = 30_000;
/** 0 in motion, 1 at a stand: the road eases between them, as the desktop's does. */
let calm = 1;
let time = 0;
let fly = -1;
let settledOnce = false;
const flow = { at: 0, v: 0, share: 0, on: false };
const lean = { x: 0, y: 0, tx: 0, ty: 0 };
// A start tries one step sharper than the last run ended at: a phone that was busy once isn't blurred for good.
let sharp = Math.min(SHARP.length - 1, Math.max(0, (Number(localStorage.getItem(SHARP_KEY)) || 0) - 1));
/** Every second frame alone, on a phone that is slow even at the least sharp. */
let halved = false;
const pace = { n: 0, sum: 0, slow: 0 };

const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
const mayMove = (): boolean => !still && !KIT.still;

const flyIn = (): void => {
  if (fly < 0) fly = 0;
};

const wake = (): void => {
  if (nap) {
    window.clearTimeout(nap);
    nap = 0;
  }
  if (!raf && stage && document.visibilityState === "visible") raf = requestAnimationFrame(frame);
};
/** The page moves something the road follows: the next frames come at the screen's rate. */
export function stir(ms = 1500): void {
  quickTill = Math.max(quickTill, performance.now() + ms);
  wake();
}

const looked = (): Look => ({ now: minutes(Date.now()), k: 1 / HOURS, hours: HOURS, time, clock: performance.now(), still: calm >= 1, calm: calm * calm * (3 - 2 * calm), snap: !mayMove(), focus: laneOf(focus), hot: -1, hotGate: null, held: null });
const laneOf = (key: string | null): number => (key === null ? -1 : made.lanes.findIndex((lane) => lane.path === key));

/** The camera that puts the horizon and now where the page asks for them. */
function aim(scene: Scene, down: number): void {
  const pitch = Math.atan((1 - 2 * cam.horizon) * TAN);
  const under = Math.max(0.02, pitch - Math.atan((1 - 2 * cam.near) * TAN));
  const depth = (cam.wide * scene.h) / (2 * TAN * scene.w);
  // A finger leans a narrow road less: its outer lanes stay on the screen.
  const sway = Math.min(1, cam.wide / 9);
  const slope = depth / Math.cos(pitch - under);
  const up = slope * Math.sin(under);
  const back = slope * Math.cos(under);
  const far = pitch > 0.03 ? Math.min(60, up / Math.tan(pitch)) : 60;
  scene.camera([cam.side + lean.x * 0.7 * sway, up - lean.y * 0.3 * sway + 12.3 * (1 - down), back + 30 * (1 - down)], [cam.side + lean.x * 0.55 * sway, up - Math.tan(pitch) * far, back - far]);
}

/** The chosen light stands taller than the others: its card is the one below. */
function pillars(scene: Scene, pal: typeof NIGHT, still_: boolean): void {
  for (const light of lights) {
    const on = chosen.get(light.id) ?? 0;
    if (on < 0.02 || light.state === "working" || !made.lanes[light.lane]) continue;
    const red = light.state === "red";
    const head = headAt(made, light.lane, light.id);
    const x = red ? laneX(made, light.lane) : head[0];
    const z = red ? RED_Z : head[2];
    const colour = red ? pal.crash : pal[light.agent] ?? pal.claude;
    const by = on * (still_ ? 1 : 0.86 + 0.14 * Math.sin(time * 2.6));
    for (let y = 0; y < 2.7; y += 0.07) {
      const fade = (1 - y / 2.7) ** 1.3;
      scene.put(x, 0.1 + y, z, 0.16, colour, 0.34 * fade * by);
      scene.put(x, 0.1 + y, z, 0.8, colour, 0.035 * fade * by);
    }
    scene.put(x, 0.1, z, 2.6, colour, 0.26 * by);
    scene.put(x, 0.12, z, 0.34, pal.white, 0.7 * by);
  }
}

/** The lane the deck stands on, between two of them while it is swiped. */
function lit(): [number, number] {
  if (focus !== null || !order.length) return [1, 0];
  const lane = (at: number): number => lights.find((each) => each.id === order[Math.min(at, order.length - 1)])?.lane ?? -1;
  const from = Math.floor(pos);
  const between = pos - from;
  if (!made.lanes[lane(from)] || !made.lanes[lane(from + 1)]) return [1, 0];
  const a = laneSpan(made, lane(from));
  const b = laneSpan(made, lane(from + 1));
  return [a[0] + (b[0] - a[0]) * between, a[1] + (b[1] - a[1]) * between];
}

/** The screen's own frames, told apart from the ones the road skips on a fast screen. */
let beat = 0;
/** Three slow stretches in a row while nothing but the road moves (a swipe's or a page's own work is
 * no fault of its pixels): it is painted less sharp, once a step, and it is remembered. */
function weigh(gap: number): void {
  if (gap > 200) return void (pace.n = pace.sum = 0);
  pace.n++;
  pace.sum += gap;
  if (pace.n < 50) return;
  const mean = pace.sum / pace.n;
  pace.n = pace.sum = 0;
  if (mean < 21 || halved) return void (pace.slow = 0);
  if (++pace.slow < 3) return;
  pace.slow = 0;
  if (sharp < SHARP.length - 1) {
    sharp++;
    localStorage.setItem(SHARP_KEY, String(sharp));
  } else if (mean > 25) halved = true;
}

function frame(stamp: number): void {
  raf = 0;
  const st = stage;
  if (!st || document.visibilityState !== "visible") {
    last = beat = 0;
    return;
  }
  const quick = stamp < quickTill;
  const moves = shown && mayMove() && !KIT.held() && made.lanes.length > 0 && (stamp - touched < ALONE || (fly >= 0 && fly < 3.5));
  // Only its own flow moves: 60 frames a second are enough for it, on a 120 Hz screen too.
  const gap = beat ? stamp - beat : 0;
  beat = stamp;
  if (quick) pace.n = pace.sum = 0;
  else if (moves && calm <= 0 && gap) weigh(gap);
  if (!quick && !changed && (moves || calm < 1) && stamp - drawn < (halved ? 30 : 14)) return wake();
  const real = last ? Math.min(0.25, (stamp - last) / 1000) : 0;
  last = drawn = stamp;
  const dt = Math.min(0.05, real);
  const snap = !mayMove();
  const ease = snap ? 1 : 1 - Math.exp(-dt * 4.4);
  const led = snap ? 1 : 1 - Math.exp(-dt * 16);

  calm = snap ? 1 : clamp(calm + (moves ? -real : real) / 0.9);
  const going = 1 - calm * calm * (3 - 2 * calm);
  time += real * going;
  const n = working(made);
  const to = NORMAL * busy(n);
  const shareTo = share(n, true);
  if (!flow.on) Object.assign(flow, { v: to, share: shareTo, on: true });
  else {
    const k = 1 - Math.exp(-dt * 1.1);
    flow.v += (to - flow.v) * k;
    flow.share += (shareTo - flow.share) * k;
  }
  flow.at += flow.v * going * dt;

  follow();
  let turning = changed;
  for (const key of Object.keys(want) as (keyof View)[]) {
    const to = want[key] + (BEHIND[key] - want[key]) * off;
    const way = to - cam[key];
    if (Math.abs(way) > 0.0005) {
      cam[key] += way * (off ? led : ease);
      turning = true;
    } else cam[key] = to;
  }
  for (const key of ["x", "y"] as const) {
    const way = (snap || !shown ? 0 : lean[`t${key}`]) - lean[key];
    lean[key] += way * ease * 0.5;
    if (Math.abs(way) > 0.002) turning = true;
  }
  for (const light of lights) {
    const at = order.indexOf(light.id);
    const target = at < 0 || focus !== null ? 0 : Math.max(0, 1 - Math.abs(at - pos));
    const have = chosen.get(light.id) ?? 0;
    const way = target - have;
    if (Math.abs(way) > 0.004) {
      chosen.set(light.id, have + way * (snap ? 1 : 1 - Math.exp(-dt * 14)));
      turning = true;
    } else chosen.set(light.id, target);
  }
  // The camera comes down once, the first time the road has something on it.
  if (fly >= 0 && fly < 3.5) {
    fly = snap || !shown ? 9 : fly + dt;
    turning = true;
  }
  const down = fly < 0 ? 1 : 1 - (1 - clamp((fly - 0.1) / 3.4)) ** 3;
  if (landed.value !== (fly >= 0 && down > 0.9)) landed.value = fly >= 0 && down > 0.9;

  const live = moves || calm < 1 || turning;
  if (live || !st.frame) {
    const scene = st.scene;
    scene.w = st.w;
    scene.h = st.h;
    scene.scale = SHARP[sharp];
    aim(scene, down);
    const at = looked();
    const pal = st.day ? DAY : NIGHT;
    const eased = paint(scene, made, at, pal, st.pool);
    const near = scene.project(cam.side, 0, 0);
    const mid = near && scene.pick(near[0], near[1] + (scene.h - near[1]) / 3);
    const foot = near && scene.pick(near[0], scene.h);
    pillars(scene, pal, at.still);
    tunnel(scene, pal, { at: flow.at, v: flow.v * going, share: flow.share, hours: HOURS, shift: 0, foot: foot ? foot.z : 6, still: snap });
    st.frame = {
      time,
      intro: fly < 0 ? 1 : clamp(fly / 1.3),
      now: at.now,
      k: at.k,
      kp: KP,
      road: [ground.left, ground.right],
      edges: ground.edges,
      edgeCount: ground.edgeCount,
      divs: ground.divs,
      divCount: ground.divCount,
      divNear: clamp(mid ? mid.z : 3, 0.6, 8),
      hot: lit(),
      focus: at.focus >= 0 ? laneSpan(made, at.focus) : [1, 0],
      drop: [1, 0, 0, 0],
      dropCol: [0, 0, 0],
      pads: [-2.4, 0],
      dry: dryStretch(made, at),
      pool: st.pool,
      poolAt: ground.poolAt,
      pools: ground.pools,
    };
    st.render(st.frame, SHARP[sharp]);
    framed?.();
    if (eased) stir(60);
  }
  changed = false;
  if (!settledOnce && made.lanes.length) settledOnce = true;
  KIT.before(st, null, !live);
  st.draw(null);
  const more = KIT.after();
  if (live) wake();
  // What only breathes (a pulse) goes on over the kept road at half the rate.
  else if (more && !raf) {
    beat = 0;
    nap = window.setTimeout(() => ((nap = 0), wake()), 32);
  }
  else if (!raf) last = beat = 0;
}

/** Once, before the app mounts: the ground, the canvas under the words, the kit listening. */
export function mountRoad(): void {
  document.documentElement.dataset.hud = "";
  const canvas = document.createElement("canvas");
  canvas.id = "hud-gl";
  canvas.setAttribute("aria-hidden", "true");
  const under = document.createElement("div");
  under.id = "hud-ground";
  under.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);
  document.body.prepend(under);
  KIT.start();
  const make = (): void => {
    try {
      stage = new Stage(canvas);
    } catch {
      stage = null;
      KIT.detach();
      return;
    }
    stage.resize();
    changed = true;
    KIT.attach(stage, {
      // The size `resize` keeps: asked for on every frame, the window's own would lay the page out again.
      lens: () => ({ x: 0, y: 0, w: stage?.w ?? 1, h: stage?.h ?? 1 }),
      wake: () => stir(60),
      page: () => 0,
      laneAt: (id) => lightAt(String(id)),
    });
    wake();
  };
  canvas.addEventListener("webglcontextlost", (event) => {
    // Asked back: the restored context gets a new stage.
    event.preventDefault();
    stage = null;
    landed.value = false;
    KIT.detach();
  });
  canvas.addEventListener("webglcontextrestored", make);
  window.addEventListener("resize", () => {
    stage?.resize();
    changed = true;
    stir(300);
  });
  document.addEventListener("visibilitychange", () => {
    last = 0;
    touched = performance.now();
    changed = true;
    wake();
  });
  new MutationObserver(() => {
    changed = true;
    stir(300);
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  // A finger leans the road, as the pointer does on the desktop, and any touch sets it going again.
  const touch = (event: PointerEvent): void => {
    touched = performance.now();
    if (!shown) return;
    lean.tx = clamp((event.clientX / window.innerWidth) * 2 - 1, -1, 1);
    lean.ty = clamp((event.clientY / window.innerHeight) * 2 - 1, -1, 1);
    stir(300);
  };
  const lift = (): void => {
    touched = performance.now();
    lean.tx = lean.ty = 0;
    if (shown) stir(300);
  };
  window.addEventListener("pointerdown", touch, { passive: true });
  window.addEventListener("pointermove", touch, { passive: true });
  window.addEventListener("pointerup", lift, { passive: true });
  window.addEventListener("pointercancel", lift, { passive: true });
  window.addEventListener("touchmove", () => (touched = performance.now()), { passive: true });
  // What stands on the road moves with the clock, a road at rest too.
  window.setInterval(() => {
    if (!shown) return;
    changed = true;
    wake();
  }, 30_000);
  make();
}
