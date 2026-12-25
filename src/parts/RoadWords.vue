<script setup lang="ts">
// The words laid over the road of the Overview: beside each light its session's name and how long, a
// refill's time over its arch, the next lap's over its gate. They follow the road's own frames
// (`onFrame`), are moved by transforms alone and measured only when their words change.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { Agent } from "@pw/lib/types";
import { size } from "../lib/comfort";
import { ago, agentName, clock, when } from "../lib/format";
import { t } from "../lib/i18n";
import { laneOf, lanes, nextLap, refills, waiting } from "../lib/night";
import { archAt, chosenAt, gateAt, landed, lightAt, onFrame, stir } from "../lib/road";
import { now, view } from "../lib/store";
import type { SessionRow } from "../lib/types";

const props = defineProps<{ /** How much of them shows, 1 to 0 as the page scrolls. */ shown: number; /** The foot of the page's head: no word stands over it. */ top: number }>();
const emit = defineEmits<{ (e: "card", id: string): void; (e: "session", project: string, session: SessionRow): void }>();

type Word = { id: string; name: string; time: string; tone: string; wait: boolean; press: () => void };
const words = computed<Word[]>(() => [
  ...waiting.value
    .filter((item) => laneOf(item.project) >= 0)
    .map((item): Word => ({
      id: item.id,
      name: item.kind === "wait" ? item.wait.name ?? item.wait.projectName : item.kind === "canvas" ? item.canvas.title : item.run.projectName,
      time: item.kind === "run" ? t("home.ciRed") : ago(item.since, now.value),
      tone: item.kind === "run" ? "bad" : item.agent,
      wait: true,
      press: () => emit("card", item.id),
    })),
  ...lanes.value.flatMap((p) =>
    p.sessions
      .filter((s) => s.state === "working" || s.state === "background")
      .map((s): Word => ({ id: s.handle, name: p.name, time: s.since ? clock(now.value - s.since) : t(`state.${s.state}`), tone: s.agent, wait: false, press: () => emit("session", p.key, s) })),
  ),
]);
const arches = computed(() => refills.value.slice(0, 2).map((each) => ({ key: each.agent as Agent, at: each.at, text: t("night.refill", { agent: agentName(each.agent), at: when(each.at) }) })));
const lap = computed(() => (nextLap.value ? `${when(nextLap.value.next)} ${nextLap.value.name}` : ""));

const host = ref<HTMLElement | null>(null);
/** Each word's own size and what it says now, read once a change. */
const boxes = new Map<HTMLElement, [number, number]>();
const said = new Map<HTMLElement, string>();
function measure(): void {
  for (const el of host.value?.querySelectorAll<HTMLElement>("[data-w]") ?? []) boxes.set(el, [el.offsetWidth, el.offsetHeight]);
  for (const el of [...boxes.keys()]) if (!el.isConnected) (boxes.delete(el), said.delete(el));
}

function place(): void {
  const el = host.value;
  if (!el) return;
  const w = window.innerWidth;
  const used: [number, number, number, number][] = [];
  const put = (word: HTMLElement | null, x: number, y: number, strength: number): void => {
    const box = word && boxes.get(word);
    if (!word || !box) return;
    let s = landed.value && y >= props.top ? strength : 0;
    if (s > 0.5) {
      if (used.some((u) => x < u[0] + u[2] && u[0] < x + box[0] && y < u[1] + u[3] - 6 && u[1] < y + box[1] - 6)) s = 0;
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
  for (const word of [...words.value].sort((a, b) => chosenAt(b.id) - chosenAt(a.id))) {
    const node = at(word.id);
    const point = lightAt(word.id, word.wait ? 2.25 : 0.62);
    const box = node && boxes.get(node);
    if (!point || !box) {
      if (node) (said.delete(node), (node.style.visibility = "hidden"));
      continue;
    }
    const x = point[0] + 10;
    put(node, Math.max(8, x + box[0] > w - 8 ? x - box[0] - 20 : x), point[1] - (word.wait ? 22 : 40), word.wait ? Math.max(0, Math.min(1, (chosenAt(word.id) - 0.55) / 0.4)) : 1);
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
}

watch(
  // The seconds of a clock change no width: digits are as wide as each other.
  () => [size.value, ...words.value.map((word) => `${word.id} ${word.name} ${word.time.length}`), ...arches.value.map((arch) => arch.text), lap.value, view.value?.lang].join("\n"),
  () => nextTick(() => (measure(), stir(80))),
);
onMounted(() => {
  measure();
  onFrame(place);
  void document.fonts?.ready.then(() => (measure(), stir(80)));
});
onBeforeUnmount(() => onFrame(null));
watch([landed, () => props.top], () => stir(80));
const off = computed(() => props.shown < 0.08);
</script>

<template>
  <div ref="host" class="rw" aria-hidden="true" :style="{ opacity: landed ? shown : 0, visibility: off ? 'hidden' : undefined }">
    <button v-for="word in words" :key="word.id" type="button" tabindex="-1" class="lb" :data-w="word.id" @click="word.press"><b>{{ word.name }}</b><span :class="`${word.tone}-t`">{{ word.time }}</span></button>
    <div v-for="arch in arches" :key="arch.key" class="gt" :class="`${arch.key}-t`" :data-w="`arch:${arch.key}`">{{ arch.text }}</div>
    <div v-if="lap" class="gt lap" data-w="gate">{{ lap }}</div>
  </div>
</template>
