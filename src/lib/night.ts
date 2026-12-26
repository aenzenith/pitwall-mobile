// What the Mac's view puts on the phone's road (`lib/road`): a lane for each project worth one, a
// light for each session that waits or works, each canvas and red run that waits on the user, the
// next refills and the next lap. And the Overview's deck: what waits on the user, in one order.

import { computed, reactive, ref, watch } from "vue";
import type { Agent } from "@pw/lib/types";
import { waitingCanvases } from "./canvas";
import { feed, type Coming, type Gate, type Lane, type Light } from "./road";
import { probe, view } from "./store";
import type { CanvasRow, LapRow, ProjectRow, RunRow, WaitRow } from "./types";

/** One thing that waits on the user: a card in the Overview's deck and a light on the road. */
export type Item =
  | { id: string; kind: "wait"; project: string; agent: Agent; since: number; wait: WaitRow }
  | { id: string; kind: "canvas"; project: string; agent: Agent; since: number; canvas: CanvasRow }
  | { id: string; kind: "run"; project: string; agent: Agent; since: number; run: RunRow };

export const reds = computed(() => (view.value?.runs ?? []).filter((run) => run.run === "failed" && !run.hidden));

/** What waits, as the deck and the pager show it: the sessions, then the canvases, then the red runs. */
export const items = computed<Item[]>(() => [
  ...(view.value?.waits ?? []).map((wait): Item => ({ id: wait.handle, kind: "wait", project: wait.project, agent: wait.agent, since: wait.since, wait })),
  ...waitingCanvases.value.map((canvas): Item => ({ id: `canvas:${canvas.id}`, kind: "canvas", project: canvas.project, agent: canvas.agent, since: canvas.at, canvas })),
  ...reds.value.map((run): Item => ({ id: `run:${run.project}`, kind: "run", project: run.project, agent: "claude", since: 0, run })),
]);

/** Dealt with here a moment ago: out of the deck and the counts before the Mac's view says so. One
 * the Mac still holds some seconds later comes back. */
const dealt = reactive(new Set<string>());
const mark = (item: Item): string => (item.kind === "wait" ? `${item.id}|${item.wait.kind}|${item.wait.tool ?? ""}|${item.since}` : item.id);
export function deal(item: Item): void {
  const key = mark(item);
  dealt.add(key);
  window.setTimeout(() => dealt.delete(key), 5000);
}
/** What still waits, as the user knows it. */
export const waiting = computed(() => items.value.filter((item) => !dealt.has(mark(item))));

/** The lane a project's page stands on: always on the road while it is open. */
export const standing = ref<string | null>(null);
/** More lanes than this don't read on a phone; fewer than the least look like no road. */
const LANES = 10;
const LEAST = 3;

const works = (p: ProjectRow): boolean => p.sessions.some((s) => s.state === "working" || s.state === "background");

const serves = (p: ProjectRow): boolean => p.server !== "stopped" && p.server !== "stopping";

/** The projects with a lane, in the Mac's order: the open one, and each where something waits, works
 * or serves. The others stay off the road, so that these stand near and whole on the screen; only
 * where they are fewer than the least do others keep them company, a favourite first. */
export const lanes = computed<ProjectRow[]>(() => {
  const all = view.value?.projects ?? [];
  const waiting = new Set(items.value.map((item) => item.project));
  const rank = (p: ProjectRow): number =>
    p.key === standing.value ? 0 : waiting.has(p.key) ? 1 : works(p) ? 2 : serves(p) ? 3 : p.favourite ? 4 : 5;
  const ranked = all.map((p, at) => ({ p, at, rank: rank(p) })).sort((a, b) => a.rank - b.rank || a.at - b.at);
  const count = Math.min(LANES, Math.max(LEAST, ranked.filter((each) => each.rank < 4).length));
  const picked = new Set(ranked.slice(0, count).map((each) => each.p.key));
  return all.filter((p) => picked.has(p.key));
});
/** Those of them only a server lights: they have a name of their own on the road. */
export const servers = computed(() => lanes.value.filter((p) => serves(p) && !works(p) && !waiting.value.some((item) => item.project === p.key)));
export const laneOf = (project: string): number => lanes.value.findIndex((p) => p.key === project);

/** The laps' next runs, read from the Mac as its laps change (the view holds only their counts). */
const jobs = ref<LapRow[]>([]);
watch(
  () => JSON.stringify(view.value?.laps ?? null),
  async () => {
    if (!view.value?.laps.jobs) {
      jobs.value = [];
      return;
    }
    const reply = await probe<{ jobs: LapRow[] }>("laps.list");
    if (reply.data && view.value) jobs.value = reply.data.jobs;
  },
  { immediate: true },
);

/** How far ahead the road reaches. */
const AHEAD = 4 * 3600_000;
const soon = (at: number | null | undefined): at is number => at != null && at > Date.now() && at < Date.now() + AHEAD;

export const refills = computed<Coming[]>(() => {
  const list: Coming[] = [];
  for (const agent of ["claude", "codex", "antigravity"] as const) {
    // The account in use comes first; of its two refills the road shows the nearer one.
    const row = (view.value?.fuel ?? []).find((each) => each.agent === agent);
    const at = [row?.sessionRefill, row?.weekRefill].filter(soon).sort((a, b) => a - b)[0];
    if (at !== undefined) list.push({ agent, at });
  }
  return list.sort((a, b) => a.at - b.at);
});
export const nextLap = computed<LapRow | null>(() => jobs.value.filter((job) => !job.paused && !job.running && soon(job.next)).sort((a, b) => a.next! - b.next!)[0] ?? null);

const WAITS = { permission: "permission", question: "asking", finished: "finished", blocked: "finished" } as const;

const shown = computed(() => {
  const list: Light[] = [];
  const put = (id: string, project: string, state: Light["state"], agent: Agent, since: number, bg = false): void => {
    const lane = laneOf(project);
    if (lane >= 0) list.push({ id, lane, state, agent, since, ...(bg ? { bg } : {}) });
  };
  for (const item of items.value) {
    if (item.kind === "wait") put(item.id, item.project, WAITS[item.wait.kind], item.agent, item.since);
    else if (item.kind === "canvas") put(item.id, item.project, "finished", item.agent, item.since);
    else put(item.id, item.project, "red", item.agent, 0);
  }
  for (const p of lanes.value) for (const s of p.sessions) if (s.state === "working" || s.state === "background") put(s.handle, p.key, "working", s.agent, s.since ?? 0, s.state === "background");
  const serving = (p: ProjectRow): Lane["serving"] => (p.server === "busy" ? "starting" : p.server === "stopping" ? "stopped" : p.server);
  const lap = nextLap.value;
  const lane = lap?.project ? laneOf(lap.project) : -1;
  const gate: Gate | null = lap && lane >= 0 ? { lane, at: lap.next! } : null;
  return { lanes: lanes.value.map((p): Lane => ({ key: p.key, name: p.name, serving: serving(p) })), lights: list, refills: refills.value, gate };
});

/** The road follows the Mac's view, and only what it draws of it: a view that moved nothing here
 * costs no frame. */
export function followRoad(): void {
  let was = "";
  watch(
    shown,
    (now) => {
      const is = JSON.stringify(now);
      if (is === was) return;
      was = is;
      // A red run's own moment isn't in the Mac's view: its gate stands a little before now.
      const before = Date.now() - 14 * 60_000;
      feed({ ...now, lights: now.lights.map((each) => ({ ...each, since: each.since || before })) });
    },
    { immediate: true },
  );
}
