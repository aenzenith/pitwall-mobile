// How each of the dock's icons moves at a tap. Every frame is written into the icon's own drawing, as
// attributes: a CSS animation has the browser lift the icon onto a layer of its own, which draws it a
// little softer and half a pixel aside, so it jumped at the tap and again at the end. At 0 ms, and once
// it is over, an icon has exactly the drawing it rests with.
export type Moved = "home" | "projects" | "board" | "terminal";
type Keys = readonly (readonly [ms: number, value: number])[];

/** From one key to the next with no start and no stop to be seen: speed and pull are nought at both. */
function along(ms: number, keys: Keys): number {
  for (let at = 1; at < keys.length; at++) {
    const [to, value] = keys[at];
    if (ms >= to) continue;
    const [from, before] = keys[at - 1];
    const x = Math.max(0, (ms - from) / (to - from));
    return before + (value - before) * x * x * x * (x * (x * 6 - 15) + 10);
  }
  return keys[keys.length - 1][1];
}
const later = (keys: Keys, by: number): Keys => keys.map(([ms, value]) => [ms ? ms + by : by, value] as const);
const n = (value: number): string => String(Math.round(value * 1000) / 1000);

const ARC = "M4.2 16.5a8.5 8.5 0 1 1 15.6 0";
/** The gauge's arc drawn up to a part of its length. */
function arc(part: number): string {
  if (part >= 0.9999) return ARC;
  const from = Math.PI - Math.asin(3.378 / 8.5);
  const sweep = Math.PI + 2 * Math.asin(3.378 / 8.5);
  const to = from + sweep * part;
  return `M4.2 16.5A8.5 8.5 0 ${sweep * part > Math.PI ? 1 : 0} 1 ${n(12 + 8.5 * Math.cos(to))} ${n(13.122 + 8.5 * Math.sin(to))}`;
}

const LAMP: Keys = [[0, 0], [260, 1], [520, 0.35], [740, 1], [1000, 0]];
/** Each icon gathers itself and is drawn anew. */
const MOVE = {
  needle: [[0, 0], [460, -104], [900, 14], [1180, 0]],
  arc: [[0, 1], [460, 0.3], [900, 1]],
  part: [[0, 0], [400, 2.2], [900, 0]],
  columns: [[[0, 15], [400, 5], [900, 15]], [[0, 9.5], [400, 4], [900, 9.5]], [[0, 12], [400, 4.5], [900, 12]]],
  chevron: [[0, 0], [340, -2.4], [660, 1.4], [940, 0]],
  line: [[0, 6], [340, 0.01], [440, 0.01], [860, 6]],
  blink: [[0, 1], [860, 1], [990, 0.4], [1140, 1]],
} satisfies Record<string, Keys | readonly Keys[]>;
const LAST = 1200;

/** Writes the icon as it stands `ms` after the tap: null at rest. */
export function pose(icon: Element, root: Moved, ms: number | null): void {
  const part = icon.querySelector("g")?.children;
  if (!part) return;
  const at = ms ?? 0;
  const set = (index: number, name: string, value: string | null): void => {
    if (value === null) part[index].removeAttribute(name);
    else part[index].setAttribute(name, value);
  };
  if (root === "home") {
    const turn = along(at, MOVE.needle);
    set(0, "d", arc(along(at, MOVE.arc)));
    set(1, "transform", turn ? `rotate(${n(turn)} 12 14.6)` : null);
  } else if (root === "projects") {
    const apart = along(at, MOVE.part);
    for (const [index, way] of [[0, -1], [1, 1], [2, -1], [3, 1]] as const) set(index, "transform", apart ? `translate(0 ${n(apart * way)})` : null);
    for (const [index, by] of [[2, 0], [3, 110]] as const) {
      const lit = along(at, later(LAMP, by));
      set(index, "stroke", lit ? `color-mix(in srgb, #3ddc84 ${n(lit * 100)}%, currentColor)` : null);
      set(index, "stroke-width", lit ? n(1.5 + 1.9 * lit) : null);
    }
  } else if (root === "board") {
    MOVE.columns.forEach((keys, index) => set(index, "height", n(along(at, later(keys, index * 60)))));
  } else {
    const push = along(at, MOVE.chevron);
    const seen = along(at, MOVE.blink);
    set(0, "transform", push ? `translate(${n(push)} 0)` : null);
    set(1, "d", `M13 18h${n(along(at, MOVE.line))}`);
    set(1, "stroke-opacity", seen < 1 ? n(seen) : null);
  }
}

/** Moves the icon once. A frame that comes late holds the motion back rather than making it skip. */
export function move(icon: Element, root: Moved, done: () => void): () => void {
  let ms = 0;
  let before = 0;
  let frame = requestAnimationFrame(function step(now) {
    if (before) ms += Math.min(24, now - before);
    before = now;
    if (ms >= LAST) {
      pose(icon, root, null);
      done();
      return;
    }
    pose(icon, root, ms);
    frame = requestAnimationFrame(step);
  });
  return () => {
    cancelAnimationFrame(frame);
    pose(icon, root, null);
  };
}
