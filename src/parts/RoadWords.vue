<script setup lang="ts">
// The words laid over the road of the Overview: beside each light that waits its session's name
// and how long, by a lane at work its project's and how long each of its agents has been, on a lane
// only a server lights its project's name and the server's port, a refill's time over its arch, the next lap's over its gate. They follow the road's own frames
// (`onFrame`), are moved by transforms alone and measured only when their words change.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { Agent } from "@pw/lib/types";
import { size } from "../lib/comfort";
import { ago, agentName, clock, when } from "../lib/format";
import { t } from "../lib/i18n";
import { laneOf, lanes, nextLap, refills, servers, waiting } from "../lib/night";
import { archAt, chosenAt, gateAt, landed, laneAt, lightAt, onFrame, stir } from "../lib/road";
import { now, view } from "../lib/store";
import { away, sliding } from "../lib/tabs";
import type { SessionRow } from "../lib/types";

const props = defineProps<{ /** How much of them shows, 1 to 0 as the page scrolls. */ shown: number; /** The foot of the page's head: no word stands over it. */ top: number }>();
const emit = defineEmits<{ (e: "card", id: string): void; (e: "session", project: string, session: SessionRow): void; (e: "project", key: string): void }>();

type Time = { text: string; tone: string };
type Word = { id: string; name: string; times: Time[]; lane?: string; wait: boolean; press: () => void };
const words = computed<Word[]>(() => [
  ...waiting.value
    .filter((item) => laneOf(item.project) >= 0)
    .map((item): Word => ({
      id: item.id,
      name: item.kind === "wait" ? item.wait.name ?? item.wait.projectName : item.kind === "canvas" ? item.canvas.title : item.run.projectName,
      times: [item.kind === "run" ? { text: t("home.ciRed"), tone: "bad" } : { text: ago(item.since, now.value), tone: item.agent }],
      wait: true,
      press: () => emit("card", item.id),
    })),
  ...lanes.value.flatMap((p): Word[] => {
    const at = p.sessions.filter((s) => s.state === "working" || s.state === "background");
    if (!at.length) return [];
    const times = at.slice(0, 3).map((s) => ({ text: s.since ? clock(now.value - s.since) : t(`state.${s.state}`), tone: s.agent }));
    return [{ id: at[0].handle, name: p.name, times, wait: false, press: () => (at.length > 1 ? emit("project", p.key) : emit("session", p.key, at[0])) }];
  }),
  ...servers.value.map((p): Word => ({ id: `lane:${p.key}`, name: p.name, times: [p.server === "crashed" ? { text: t("night.down"), tone: "bad" } : p.server === "running" ? { text: p.port ? `:${p.port}` : t("project.running"), tone: "run" } : { text: t("project.starting"), tone: "warn" }], lane: p.key, wait: false, press: () => emit("project", p.key) })),
]);
const arches = computed(() => refills.value.slice(0, 2).map((each) => ({ key: each.agent as Agent, at: each.at, text: t("night.refill", { agent: agentName(each.agent), at: when(each.at) }) })));
const lap = computed(() => (nextLap.value ? `${when(nextLap.value.next)} ${nextLap.value.name}` : ""));

const host = ref<HTMLElement | null>(null);
/** Each word's own size and what it says now, read once a change. */
const boxes = new Map<HTMLElement, [number, number]>();
const said = new Map<HTMLElement, string>();
/** Where a word stands, clear of the others (its row twice, one more on the light's left; -1: nowhere),
 * and how far over its own place it is on its way there. */
const seats = new Map<string, number>();
const lifts = new Map<string, number>();
const ties = new WeakMap<HTMLElement, string>();
/** A row's height, and how many there are at most: fewer for what the deck names already. */
const ROW = 36;
const ROWS = 5;
const WAIT_ROWS = 3;
function measure(): void {
  for (const el of host.value?.querySelectorAll<HTMLElement>("[data-w]") ?? []) boxes.set(el, [el.offsetWidth, el.offsetHeight]);
  for (const el of [...boxes.keys()]) if (!el.isConnected) (boxes.delete(el), said.delete(el));
}

function place(): void {
  const el = host.value;
  if (!el) return;
  const w = window.innerWidth;
  const used: [number, number, number, number][] = [];
  let easing = false;
  const free = (x: number, y: number, box: [number, number]): boolean => !used.some((u) => x < u[0] + u[2] + 6 && u[0] < x + box[0] + 6 && y < u[1] + u[3] - 13 && u[1] < y + box[1] - 13);
  const put = (word: HTMLElement | null, x: number, y: number, strength: number, weighed = true): void => {
    const box = word && boxes.get(word);
    if (!word || !box) return;
    let s = landed.value && y >= props.top ? strength : 0;
    if (weighed && s > 0.5) {
      if (!free(x, y, box)) s = 0;
      else used.push([x, y, box[0], box[1]]);
    }
    const is = `${s.toFixed(2)} ${x.toFixed(1)} ${y.toFixed(1)}`;
    if (said.get(word) === is) return;
    said.set(word, is);
    word.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    word.style.opacity = s.toFixed(2);
    word.style.visibility = s > 0.05 ? "visible" : "hidden";
  };
  const at = (id: string): HTMLElement | null => el.querySelector(`[data-w="${CSS.escape(id)}"]`);
  // The chosen card's word stands by its tall light; the others low beside theirs, a row higher where
  // another word is in the way: what works comes before what only waits its turn in the deck.
  const first = (word: Word): number => (chosenAt(word.id) > 0.5 ? 0 : word.wait ? 2 : 1);
  for (const word of [...words.value].sort((a, b) => first(a) - first(b))) {
    const node = at(word.id);
    const tall = word.wait ? chosenAt(word.id) : 0;
    const point = word.lane !== undefined ? laneAt(word.lane) : lightAt(word.id, 0.62 + 1.63 * tall);
    const box = node && boxes.get(node);
    if (!point || !box) {
      if (node) (said.delete(node), (node.style.visibility = "hidden"));
      continue;
    }
    const foot = point[1] - 40 + 18 * tall;
    // A place is a row and a side of the light: the one it stood in last, else the lowest free one.
    const right = Math.max(8, Math.min(w - box[0] - 8, point[0] + 10));
    const left = point[0] - 10 - box[0];
    const most = word.wait && tall < 0.5 ? WAIT_ROWS : ROWS;
    const fits = (at: number): boolean => (at % 2 ? left >= 8 : point[0] + box[0] <= w - 2) && free(at % 2 ? left : right, foot - (at >> 1) * ROW, box);
    let seat = seats.get(word.id) ?? -1;
    if (seat < 0 || seat >= most * 2 || !fits(seat) || (seat > 1 && fits(0))) {
      seat = 0;
      while (seat < most * 2 && !fits(seat)) seat++;
      if (seat === most * 2) seat = -1;
    }
    seats.set(word.id, seat);
    const flip = seat > 0 && seat % 2 === 1;
    const x = flip ? left : right;
    const to = seat < 0 ? 0 : (seat >> 1) * ROW;
    if (seat >= 0 && foot - to >= props.top) used.push([x, foot - to, box[0], box[1]]);
    const from = lifts.get(word.id) ?? to;
    const lift = Math.abs(to - from) < 0.5 ? to : from + (to - from) * 0.2;
    lifts.set(word.id, lift);
    if (lift !== to) easing = true;
    // A word that stands higher is tied to its light by a thin line.
    const tie = `${Math.round(lift)}px`;
    if (ties.get(node) !== tie) (ties.set(node, tie), node.style.setProperty("--tie", tie));
    node.classList.toggle("flip", flip);
    put(node, x, foot - lift, seat < 0 ? 0 : word.wait ? 0.78 + 0.22 * tall : 1, false);
  }
  const over = (id: string, point: [number, number] | null): void => {
    const node = at(id);
    const box = node && boxes.get(node);
    if (!node || !box) return;
    if (!point) return void (said.delete(node), (node.style.visibility = "hidden"));
    put(node, Math.max(8, Math.min(w - box[0] - 8, point[0] - box[0] / 2)), point[1] - 5 - box[1], 1);
  };
  for (const arch of arches.value) over(`arch:${arch.key}`, archAt(arch.at));
  if (lap.value) over("gate", gateAt());
  if (easing) stir(60);
}

watch(
  // The seconds of a clock change no width: digits are as wide as each other.
  () => [size.value, ...words.value.map((word) => `${word.id} ${word.name} ${word.times.map((time) => time.text.length)}`), ...arches.value.map((arch) => arch.text), lap.value, view.value?.lang].join("\n"),
  () => nextTick(() => (measure(), stir(80))),
);
onMounted(() => {
  measure();
  onFrame(place);
  void document.fonts?.ready.then(() => (measure(), stir(80)));
});
onBeforeUnmount(() => onFrame(null));
watch([landed, () => props.top], () => stir(80));
/** They go before the page they lie on does: a word beside no light of its own says nothing. */
const seen = computed(() => props.shown * Math.max(0, 1 - away("home", sliding.value) * 2.4));
const off = computed(() => seen.value < 0.08);
</script>

<template>
  <div ref="host" class="rw" aria-hidden="true" :style="{ opacity: landed ? seen : 0, visibility: off ? 'hidden' : undefined }">
    <button v-for="word in words" :key="word.id" type="button" tabindex="-1" class="lb" :data-w="word.id" @click="word.press"><b>{{ word.name }}</b><span class="tm"><span v-for="(time, i) in word.times" :key="i" :class="`${time.tone}-t`">{{ time.text }}</span></span></button>
    <div v-for="arch in arches" :key="arch.key" class="gt" :class="`${arch.key}-t`" :data-w="`arch:${arch.key}`">{{ arch.text }}</div>
    <div v-if="lap" class="gt lap" data-w="gate">{{ lap }}</div>
  </div>
</template>
