<script setup lang="ts">
// What waits on the user, a card each, side by side over the road's foot. A swipe goes to the next
// one, and the pager's light, the lights on the road and its camera all follow the finger (`move`).
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { KIT } from "@pw/lib/hud/kit";
import Icon from "@pw/components/Icon.vue";
import AgentMark from "@pw/components/AgentMark.vue";
import HoldButton from "./HoldButton.vue";
import WaitCard from "./WaitCard.vue";
import { calm } from "../lib/comfort";
import { isOpen } from "../lib/canvas";
import { ago } from "../lib/format";
import { t } from "../lib/i18n";
import { deal, waiting, type Item } from "../lib/night";
import { select } from "../lib/road";
import { canManage, go, now, sign, toast, view } from "../lib/store";

const emit = defineEmits<{ (e: "move"): void }>();

const fading = ref<ReadonlySet<string>>(new Set());
const shown = waiting;

function done(item: Item, from: HTMLElement | null, works: boolean): void {
  fading.value = new Set([...fading.value, item.id]);
  const still = calm.value || KIT.still;
  if (works && !still && from?.isConnected) KIT.comet(from, { lane: item.id }, item.agent, undefined, { dur: 0.6 });
  window.setTimeout(() => {
    deal(item);
    fading.value = new Set([...fading.value].filter((each) => each !== item.id));
  }, still ? 0 : works ? 520 : 220);
}

const giving = ref(false);
async function give(item: Item & { kind: "run" }, from: HTMLElement): Promise<void> {
  if (giving.value) return;
  giving.value = true;
  const went = await sign("run.give", { project: item.project }, t("checkpoint.giveTitle", { name: item.run.projectName }));
  giving.value = false;
  if (!went) return;
  toast(t("checkpoint.given", { name: item.run.projectName }));
  done(item, from, true);
}

/* ---------- where it stands ---------- */
const deck = ref<HTMLElement | null>(null);
const pager = ref<HTMLElement | null>(null);
const glow = ref<HTMLElement | null>(null);
const at = ref(0);
let standing = "";
const tone = (item: Item | undefined): string => `var(--l-${!item ? "claude" : item.kind === "run" ? "bad" : item.agent})`;
/** The card in the middle, and how far the next one has come: 1.4 is two fifths of the way from the
 * second to the third. */
function follow(): void {
  const box = deck.value;
  const list = shown.value;
  if (!box || !list.length) {
    select([], 0);
    emit("move");
    return;
  }
  const cards = [...box.children] as HTMLElement[];
  const middles = cards.map((card) => card.offsetLeft + card.offsetWidth / 2);
  const mid = box.scrollLeft + box.clientWidth / 2;
  let i = 0;
  while (i < middles.length - 2 && mid > middles[i + 1]) i++;
  const f = middles.length < 2 ? 0 : Math.max(0, Math.min(1, (mid - middles[i]) / (middles[i + 1] - middles[i])));
  const best = Math.min(list.length - 1, f > 0.5 ? i + 1 : i);
  if (at.value !== best) at.value = best;
  standing = list[best]?.id ?? "";
  select(list.map((item) => item.id), i + f);
  shine(i, f);
  emit("move");
}
/** The pager's light: its front edge leaves first and its back edge follows, so it stretches on its
 * way and gathers again. */
function shine(i: number, f: number): void {
  const bars = [...(pager.value?.querySelectorAll<HTMLElement>("button > i") ?? [])];
  const light = glow.value;
  if (!light || !bars[i]) return;
  bars.forEach((bar, k) => (bar.style.opacity = String(1 - 0.75 * Math.max(0, 1 - Math.abs(k - i - f)))));
  const place = (bar: HTMLElement): [number, number] => [bar.offsetLeft, bar.offsetWidth];
  const a = place(bars[i]);
  const b = place(bars[Math.min(bars.length - 1, i + 1)]);
  const out = 1 - (1 - f) ** 2.2;
  const inn = f ** 2.2;
  const from = a[0] + (b[0] - a[0]) * inn;
  const to = a[0] + a[1] + (b[0] + b[1] - a[0] - a[1]) * out;
  light.style.width = `${(to - from).toFixed(2)}px`;
  light.style.transform = `translateX(${from.toFixed(2)}px)`;
  light.style.setProperty("--c", `color-mix(in oklab, ${tone(shown.value[i])} ${((1 - f) * 100).toFixed(1)}%, ${tone(shown.value[Math.min(shown.value.length - 1, i + 1)])})`);
  light.style.setProperty("--s", (1 - 0.35 * Math.sin(Math.PI * f)).toFixed(3));
}
const jump = (to: number): void => {
  if (deck.value) KIT.snapTo(deck.value, to);
};
/** The road's word was tapped: its card comes to the middle. */
function show(id: string): void {
  const to = shown.value.findIndex((item) => item.id === id);
  if (to >= 0) jump(to);
}
defineExpose({ show });

// What comes or goes beside the card being read leaves it where it is.
watch(
  () => shown.value.map((item) => item.id).join("\n"),
  async () => {
    const mine = standing;
    await nextTick();
    const box = deck.value;
    if (!box) return follow();
    const to = shown.value.findIndex((item) => item.id === mine);
    const card = box.children[to < 0 ? Math.min(at.value, box.children.length - 1) : to] as HTMLElement | undefined;
    if (card) box.scrollLeft = card.offsetLeft - (box.clientWidth - card.offsetWidth) / 2;
    follow();
  },
  { flush: "post" },
);
let sized: ResizeObserver | null = null;
watch(deck, (box) => {
  sized?.disconnect();
  if (!box) return;
  sized = new ResizeObserver(follow);
  sized.observe(box);
  for (const card of box.children) sized.observe(card);
}, { flush: "post" });
watch(() => shown.value.length, () => nextTick(() => {
  for (const card of deck.value?.children ?? []) sized?.observe(card);
}));
onMounted(follow);
onBeforeUnmount(() => {
  sized?.disconnect();
  select([], 0);
});
const nameOf = (item: Item): string => (item.kind === "wait" ? item.wait.name ?? t("home.newSession") : item.kind === "canvas" ? item.canvas.title : item.run.projectName);
</script>

<template>
  <template v-if="shown.length">
    <div ref="deck" class="deck" data-snap role="group" :aria-label="t('home.waiting')" @scroll.passive="follow">
      <template v-for="(item, i) in shown" :key="item.id">
        <WaitCard v-if="item.kind === 'wait'" :class="{ gone: fading.has(item.id) }" :wait="item.wait" :near="Math.abs(i - at) < 2" :index="i" :total="shown.length" @done="(from, works) => done(item, from, works)" />

        <article v-else-if="item.kind === 'canvas'" class="wc" data-h="pane" data-cut="16 5 16 5" :aria-label="`${i + 1} / ${shown.length}`">
          <button type="button" class="wh" @click="go('canvas', { id: item.canvas.id })">
            <span class="mk"><AgentMark :agent="item.agent" :size="20" /></span>
            <span class="tx"><strong>{{ item.canvas.title }}</strong><span class="ln">{{ item.canvas.projectName }} · <b :class="isOpen(item.canvas) && item.canvas.questions ? `${item.agent}-t` : ''">{{ !isOpen(item.canvas) ? t("canvas.homeHeld") : item.canvas.questions ? t("canvas.homeDecides", { n: item.canvas.questions }) : t("canvas.homeLooks") }}</b></span></span>
            <span class="tm">{{ ago(item.since, now) }}</span>
          </button>
          <p class="p">{{ t("night.canvasWords") }}</p>
          <div class="acts hand"><button type="button" class="most" data-h="btn" data-primary :data-tone="item.agent" data-cut="6" @click="go('canvas', { id: item.canvas.id })"><Icon name="layout" :size="18" />{{ t("night.openCanvas") }}</button></div>
        </article>

        <article v-else class="wc" :class="{ gone: fading.has(item.id) }" data-h="pane" data-cut="16 5 16 5" :aria-label="`${i + 1} / ${shown.length}`">
          <button type="button" class="wh" @click="go('checkpoint')">
            <span class="mk bad-t"><Icon name="flag" :size="20" /></span>
            <span class="tx"><strong>{{ item.run.projectName }}</strong><span class="ln"><b class="bad-t">{{ t("home.ciRed") }}</b></span></span>
          </button>
          <p class="p">{{ t("night.runWords") }}</p>
          <div class="acts hand">
            <button type="button" data-h="btn" data-cut="6" @click="go('checkpoint')">{{ t("night.seeRun") }}</button>
            <HoldButton v-if="canManage" class="most" tone="claude" :disabled="giving" :held="t('night.holdRun')" :tapped="t('checkpoint.give')" :title="t('checkpoint.giveAsk', { name: item.run.projectName })" :body="t('checkpoint.giveBody')" @fire="(from) => give(item, from)"><Icon name="zap" :size="18" /></HoldButton>
          </div>
        </article>
      </template>
    </div>
    <div v-if="shown.length > 12" class="pn" aria-hidden="true">{{ at + 1 }} / {{ shown.length }}</div>
    <div v-else-if="shown.length > 1" ref="pager" class="pg" role="group" :aria-label="t('home.waiting')">
      <button v-for="(item, i) in shown" :key="item.id" type="button" :aria-label="`${i + 1}. ${nameOf(item)}`" :aria-current="i === at ? 'true' : undefined" @click="jump(i)"><i :style="{ '--c': tone(item) }"></i></button>
      <span ref="glow" class="glow" aria-hidden="true"></span>
    </div>
    <span v-if="view" class="sr" role="status">{{ t("night.of", { n: at + 1, all: shown.length }) }}</span>
  </template>
</template>
