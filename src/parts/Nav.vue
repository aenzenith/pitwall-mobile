<script setup lang="ts">
// The dock: five pages on one line at the screen's foot. Its line rises over Delta, which sits in the
// middle; the light on it runs to the page's button, and each button moves in its own way at a tap.
// Delta's is the radio's too: held, it listens on any page, and what was said goes to Delta.
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import type { DeltaMood } from "@pw/lib/assistant";
import DeltaMark from "@pw/window/assistant/DeltaMark.vue";
import { calm } from "../lib/comfort";
import { deltaOn, held, mood, radio } from "../lib/delta";
import { t } from "../lib/i18n";
import { canManage, type Root } from "../lib/store";
import { sliding } from "../lib/tabs";
import { voiceOn } from "../lib/voice";

const props = defineProps<{ on: string }>();
const emit = defineEmits<{ (e: "go", to: Root): void }>();

/** The strokes that make a light soft without a blur, widest first: [width, opacity]. */
const SOFT = [[18, 0.03], [14.5, 0.045], [11.5, 0.06], [9, 0.08], [6.8, 0.11], [4.8, 0.16]] as const;
const RISE = "M-100 .5H-27L-14 -12.5H14L27 .5H100";
const PAGE = [[0, 0], [0.14, 0.1], [0.32, 0.58], [0.44, 0.94], [0.5, 1], [0.56, 0.94], [0.68, 0.58], [0.86, 0.1], [1, 0]] as const;
const WIDE = [[0, 0], [0.12, 0.05], [0.22, 0.2], [0.32, 0.55], [0.42, 0.92], [0.5, 1], [0.58, 0.92], [0.68, 0.55], [0.78, 0.2], [0.88, 0.05], [1, 0]] as const;
const NARROW = [[0, 0], [0.15, 0.06], [0.3, 0.32], [0.42, 0.76], [0.5, 1], [0.58, 0.76], [0.7, 0.32], [0.85, 0.06], [1, 0]] as const;

const dock = ref<HTMLElement | null>(null);

/* ---------- the page's light on the line ---------- */
const line = ref("");
/** The rise's own ground, over the glass's straight edge under it. */
const ground = ref("");
/** The gradients are moved in place: a light that runs re-renders nothing. */
const pageLight = ref<SVGLinearGradientElement | null>(null);
let light: [number, number] = [0, 0];
function shine(from: number, to: number): void {
  light = [from, to];
  pageLight.value?.setAttribute("x1", from.toFixed(1));
  pageLight.value?.setAttribute("x2", to.toFixed(1));
}
let at = -1;
let run = 0;
const HALF = 33;
const ease = (q: number): number => {
  const c = Math.min(1, Math.max(0, q));
  return c < 0.5 ? 4 * c ** 3 : 1 - (2 - 2 * c) ** 3 / 2;
};
/** The light goes along the line to the page's button, over Delta's rise too, its front edge ahead
 * of its back one. */
function place(jump = false): void {
  const nav = dock.value;
  const button = nav?.querySelector<HTMLElement>(":scope > button.on");
  const seat = nav?.querySelector<HTMLElement>(".dseat");
  if (!nav || !button || !seat || !nav.clientWidth) return;
  const width = nav.clientWidth;
  const mid = seat.offsetLeft + seat.offsetWidth / 2;
  line.value = `M0 22.5L22 .5H${mid - 27}L${mid - 14} -12.5H${mid + 14}L${mid + 27} .5H${width - 22}L${width} 22.5`;
  ground.value = `M${mid - 27.6} .4L${mid - 14} -13H${mid + 14}L${mid + 27.6} .4V3H${mid - 27.6}Z`;
  // A swipe leads it itself.
  if (sliding.value) return;
  const x = button.offsetLeft + button.offsetWidth / 2;
  if (x === at) return;
  const right = x > at;
  const first = at < 0 || jump;
  at = x;
  cancelAnimationFrame(run);
  if (first || calm.value) {
    shine(x - HALF, x + HALF);
    return;
  }
  const [a, b] = light;
  const from = performance.now();
  const way = 380 + Math.min(260, Math.abs(x - HALF - a) * 0.9);
  const step = (now: number): void => {
    const gone = now - from;
    const lead = ease(gone / (way * 0.8));
    const trail = ease((gone - way * 0.12) / (way * 0.88));
    shine(a + (x - HALF - a) * (right ? trail : lead), b + (x + HALF - b) * (right ? lead : trail));
    if (gone < way) run = requestAnimationFrame(step);
  };
  run = requestAnimationFrame(step);
}
/** In a swipe the light goes with the finger, from the one page's button to the other's: its front
 * edge leaves first and its back edge follows. */
function lead(from: Root, to: Root, f: number): void {
  const middle = (page: Root): number => {
    const button = dock.value?.querySelector<HTMLElement>(`[data-root=${page}]`);
    return button ? button.offsetLeft + button.offsetWidth / 2 : at;
  };
  const a = middle(from);
  const b = middle(to);
  cancelAnimationFrame(run);
  shine(a - HALF + (b - a) * f ** 1.7, a + HALF + (b - a) * (1 - (1 - f) ** 1.7));
  at = a + (b - a) * f;
}
watch(sliding, (now) => (now ? lead(now.from, now.to, now.f) : place()), { flush: "sync" });
watch(() => props.on, (on) => {
  // Come to by a swipe: the button moves as it does at a tap.
  if (sliding.value) play(on as Root);
  void nextTick(() => place());
});
let sized: ResizeObserver | null = null;
onMounted(() => {
  place(true);
  sized = new ResizeObserver(() => place(true));
  if (dock.value) sized.observe(dock.value);
});

/* ---------- each button's own motion ---------- */
/** The buttons in their motion, each to its own end: another tap cuts none of them short. */
const plays = reactive(new Set<Root>());
const face = ref<DeltaMood | null>(null);
const playing: number[] = [];
function tapped(to: Root): void {
  play(to);
  emit("go", to);
}
function play(to: Root): void {
  if (calm.value || plays.has(to)) return;
  plays.add(to);
  if (to === "delta") {
    if (mood.value === "idle") face.value = "told";
    runLap(true);
  }
  playing.push(window.setTimeout(() => {
    plays.delete(to);
    if (to === "delta") face.value = null;
  }, 1100));
}

/** The light that runs over Delta's rise: laps while Delta thinks, one at a tap; a lap under way
 * always ends by itself. */
const orb = ref<SVGGElement | null>(null);
const orbWide = ref<SVGLinearGradientElement | null>(null);
const orbCore = ref<SVGLinearGradientElement | null>(null);
function glide(x: number, opacity: number): void {
  if (orb.value) orb.value.style.opacity = opacity.toFixed(3);
  for (const [el, reach] of [[orbWide.value, 34], [orbCore.value, 24]] as const) {
    el?.setAttribute("x1", (x - reach).toFixed(1));
    el?.setAttribute("x2", (x + reach).toFixed(1));
  }
}
let lapFrom = 0;
let lapOnce = false;
let lapping = 0;
function lap(now: number): void {
  const p = Math.max(0, (now - lapFrom) / (lapOnce ? 1000 : 1700));
  if (p >= 1) {
    lapOnce = false;
    if (mood.value !== "think" || calm.value) {
      lapping = 0;
      glide(-58, 0);
      return;
    }
    lapFrom = now;
  } else glide(-58 * Math.cos(Math.PI * p), Math.sin(Math.PI * p) ** 0.8);
  lapping = requestAnimationFrame(lap);
}
function runLap(once: boolean): void {
  if (lapping || calm.value) return;
  lapOnce = once;
  lapFrom = performance.now();
  lapping = requestAnimationFrame(lap);
}
watch(mood, (now) => now === "think" && runLap(false), { immediate: true });

/* ---------- Delta's button held: the dock is the radio ---------- */
const hears = (): boolean => voiceOn.value && canManage.value && deltaOn.value;
const talking = computed(() => !!radio.value && radio.value.phase.value !== "idle");
const arming = ref(false);
let arm = 0;
let skipClick = false;
function press(event: PointerEvent): void {
  if (event.button || !hears() || radio.value?.phase.value !== "idle") return;
  arming.value = true;
  try {
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
  } catch {
    /* the pointer went already */
  }
  arm = window.setTimeout(() => {
    arming.value = false;
    held.value = true;
    navigator.vibrate?.(12);
    radio.value?.press();
  }, 320);
}
function lift(cut: boolean): void {
  window.clearTimeout(arm);
  arming.value = false;
  if (!held.value) return;
  held.value = false;
  skipClick = !cut;
  window.setTimeout(() => (skipClick = false), 400);
  radio.value?.letGo(cut);
}
function delta(): void {
  if (skipClick) skipClick = false;
  else tapped("delta");
}

onBeforeUnmount(() => {
  sized?.disconnect();
  cancelAnimationFrame(run);
  cancelAnimationFrame(lapping);
  playing.forEach((timer) => window.clearTimeout(timer));
  window.clearTimeout(arm);
  // The dock went from under the finger (another page, the keyboard): what was said so far goes.
  if (held.value) radio.value?.letGo();
  held.value = false;
});
</script>

<template>
  <nav ref="dock" class="nav" data-h="pane" data-cut="22 22 0 0" data-edge="trl" :aria-label="t('night.pages')" :data-mood="mood">
    <svg class="dln" aria-hidden="true"><path class="gl" :d="ground" /><path class="ln" :d="line" /></svg>
    <button type="button" data-root="home" :class="{ on: on === 'home', play: plays.has('home') }" :aria-current="on === 'home' ? 'page' : undefined" @click="tapped('home')">
      <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g><path pathLength="100" d="M4.2 16.5a8.5 8.5 0 1 1 15.6 0" /><path d="m12 14 3.6-4.6" /><circle cx="12" cy="14.6" r="1.4" fill="currentColor" stroke="none" /></g></svg><span>{{ t("nav.home") }}</span>
    </button>
    <button type="button" data-root="projects" :class="{ on: on === 'projects', play: plays.has('projects') }" :aria-current="on === 'projects' ? 'page' : undefined" @click="tapped('projects')">
      <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g><rect x="4" y="4" width="16" height="7" rx="2" /><rect x="4" y="13" width="16" height="7" rx="2" /><path d="M8 7.5h.01" /><path d="M8 16.5h.01" /></g></svg><span>{{ t("nav.projects") }}</span>
    </button>
    <button
      type="button"
      data-root="delta"
      class="dseat"
      :class="{ on: on === 'delta', play: plays.has('delta'), arming, live: talking }"
      :aria-current="on === 'delta' ? 'page' : undefined"
      :aria-label="hears() ? t('night.deltaHold') : t('nav.delta')"
      @pointerdown="press"
      @pointerup="lift(false)"
      @pointercancel="lift(true)"
      @contextmenu.prevent
      @click="delta"
    >
      <svg class="seat" data-hinert width="88" height="84" viewBox="-44 -24 88 84" aria-hidden="true">
        <defs>
          <radialGradient id="dk-arm" cx="0" cy="16" r="40" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#f0883e" stop-opacity=".5" /><stop offset=".35" stop-color="#f0883e" stop-opacity=".26" /><stop offset=".7" stop-color="#f0883e" stop-opacity=".06" /><stop offset="1" stop-color="#f0883e" stop-opacity="0" /></radialGradient>
          <clipPath id="dk-clip"><path d="M-44 0H-27L-14 -13H14L27 0H44V60H-44Z" /></clipPath>
          <linearGradient id="dk-rise" gradientUnits="userSpaceOnUse" x1="-66" y1="0" x2="66" y2="0"><stop v-for="[o, a] in WIDE" :key="o" :offset="o" :stop-opacity="a" /></linearGradient>
          <linearGradient id="dk-run" gradientUnits="userSpaceOnUse" ref="orbWide" x1="-92" y1="0" x2="-24" y2="0"><stop v-for="[o, a] in NARROW" :key="o" :offset="o" :stop-opacity="a" /></linearGradient>
          <linearGradient id="dk-core" gradientUnits="userSpaceOnUse" ref="orbCore" x1="-82" y1="0" x2="-34" y2="0"><stop v-for="[o, a] in NARROW" :key="o" :offset="o" :stop-opacity="a" /></linearGradient>
        </defs>
        <g clip-path="url(#dk-clip)"><circle class="arm" cx="0" cy="16" r="40" fill="url(#dk-arm)" /></g>
        <g class="hot"><path v-for="[w, a] in SOFT" :key="w" :d="RISE" stroke="url(#dk-rise)" :stroke-width="w" :stroke-opacity="a" /><path :d="RISE" stroke="url(#dk-rise)" stroke-width="2" /></g>
        <g ref="orb" class="orb"><path v-for="[w, a] in SOFT" :key="w" :d="RISE" stroke="url(#dk-run)" :stroke-width="w" :stroke-opacity="a" /><path :d="RISE" stroke="url(#dk-core)" stroke-width="2" /></g>
      </svg>
      <DeltaMark data-hinert :size="54" thin :state="held ? 'told' : (face ?? mood)" /><span>{{ t("nav.delta") }}</span>
    </button>
    <button type="button" data-root="board" :class="{ on: on === 'board', play: plays.has('board') }" :aria-current="on === 'board' ? 'page' : undefined" @click="tapped('board')">
      <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g><rect x="4" y="4" width="4.5" height="15" rx="1.2" /><rect x="9.75" y="4" width="4.5" height="9.5" rx="1.2" /><rect x="15.5" y="4" width="4.5" height="12" rx="1.2" /></g></svg><span>{{ t("nav.board") }}</span>
    </button>
    <button type="button" data-root="terminal" :class="{ on: on === 'terminal', play: plays.has('terminal') }" :aria-current="on === 'terminal' ? 'page' : undefined" @click="tapped('terminal')">
      <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g><path d="m5 7 5 5-5 5" /><path pathLength="100" d="M13 18h6" /></g></svg><span>{{ t("nav.terminal") }}</span>
    </button>
    <svg class="dl8" :class="{ am: on === 'delta' }" aria-hidden="true">
      <defs><linearGradient id="dk-page" gradientUnits="userSpaceOnUse" ref="pageLight" x1="0" y1="0" x2="1" y2="0"><stop v-for="[o, a] in PAGE" :key="o" :offset="o" :stop-opacity="a" /></linearGradient></defs>
      <g class="wide"><path v-for="[w, a] in SOFT" :key="w" :d="line" stroke="url(#dk-page)" :stroke-width="w" :stroke-opacity="a" /></g><path :d="line" stroke="url(#dk-page)" stroke-width="2.6" />
    </svg>
  </nav>
</template>

<style>
.nav { flex: none; margin: 0 -8px calc(-1 * var(--safe-b)); display: flex; height: auto; padding: 5px 20px calc(12px + var(--safe-b)); position: relative; z-index: 3; }
.nav > button { display: flex; align-items: center; border: 0; background: none; font-family: inherit; color: var(--ink); opacity: .66; transition: opacity .35s ease, color .35s ease; }
.nav > button.on { opacity: 1; color: var(--strong); }
.nav > button:focus-visible { outline: 2px solid var(--strong); outline-offset: -4px; }
html[data-theme=light] .nav > button { opacity: .78; }
html[data-theme=light] .nav > button.on { opacity: 1; }
.nav > button { flex: 1 1 0; min-width: 0; height: auto; min-height: 60px; flex-direction: column; justify-content: center; gap: 4px; font-size: min(.82em, 12.4px); padding: 0; touch-action: none; }
.nav > button { gap: 3px; min-height: 62px; }
.nav > button > svg { flex: none; margin: 0; }
.nav .dmark { width: 50px !important; height: 50px !important; margin: 0 !important; position: relative; top: 3px; }
.nav { --pk: #0f1116; --sc: #94a5cb; --fd: #05070b; }
html[data-theme=light] .nav { --pk: #f8f9fd; --sc: #878e9b; --fd: #cfd0d5; }
.nav > button.dseat { flex: 1.1 1 0; opacity: 1; position: relative; }
.nav > .dseat > span { color: var(--strong); }
.nav .dmark { width: 54px !important; height: 54px !important; margin: -19px 0 -5px !important; position: relative; }
.nav > .dseat > .seat { position: absolute; left: 50%; top: -29px; width: 88px; height: 84px; margin: 0 0 0 -44px; overflow: visible; pointer-events: none; }
.seat path { fill: none; stroke-linejoin: round; }
.seat .arm { opacity: 0; transform: scale(.3); transform-origin: 0 16px; transition: opacity .4s ease, transform .4s ease; }
.dseat.arming .arm { opacity: .8; transform: none; transition: opacity .3s linear .04s, transform .3s ease-out .04s; }
.dseat.live .arm { opacity: 1; transform: none; animation: seatp 1.8s ease-in-out infinite; }
#dk-rise stop { stop-color: #ffb06a; }
#dk-run stop { stop-color: #ff9d4d; }
#dk-core stop { stop-color: #fff0e0; }
html[data-theme=light] #dk-rise stop { stop-color: #e0671c; }
html[data-theme=light] #dk-run stop { stop-color: #e0671c; }
html[data-theme=light] #dk-core stop { stop-color: #8a3a10; }
.seat .hot { opacity: 0; transition: opacity .5s ease; }
.dseat.on .hot { opacity: .8; }
.dseat.arming .hot, .dseat.live .hot { opacity: 1; }
.seat .orb { opacity: 0; }
.nav[data-mood=think] .hot { opacity: .4; }
.nav[data-mood=ask] .hot { opacity: 1; animation: seatp 2.6s ease-in-out infinite; }
@keyframes seatp {
  50% { opacity: .45; }
}
/* Each motion begins and ends at the icon as it rests: it draws in softly, then plays. */
.nav .play g > * { animation-duration: .9s; animation-fill-mode: both; animation-timing-function: ease-in-out; }
.nav [data-root=home].play path:nth-child(1) { stroke-dasharray: 100 200; animation-name: n-arc; }
.nav [data-root=home].play path:nth-child(2) { transform-origin: 12px 14.6px; animation-name: n-needle; animation-duration: 1.05s; }
@keyframes n-arc {
  0% { stroke-dashoffset: 0; }
  32% { stroke-dashoffset: 72; animation-timing-function: cubic-bezier(.35, 0, .2, 1); }
  100% { stroke-dashoffset: 0; }
}
@keyframes n-needle {
  0% { transform: none; }
  30% { transform: rotate(-104deg); }
  62% { transform: rotate(22deg); }
  80% { transform: rotate(-7deg); }
  100% { transform: none; }
}
.nav [data-root=projects].play g > :is(:nth-child(1), :nth-child(3)) { animation-name: n-top; }
.nav [data-root=projects].play g > :is(:nth-child(2), :nth-child(4)) { animation-name: n-low; }
.nav [data-root=projects].play g > :nth-child(3) { animation: n-top .9s ease-in-out both, n-led .9s .05s ease-in-out; }
.nav [data-root=projects].play g > :nth-child(4) { animation: n-low .9s ease-in-out both, n-led .9s .15s ease-in-out; }
@keyframes n-top {
  0%, 100% { transform: none; }
  36% { transform: translateY(-2.2px); }
  72% { transform: translateY(.5px); }
}
@keyframes n-low {
  0%, 100% { transform: none; }
  36% { transform: translateY(2.2px); }
  72% { transform: translateY(-.5px); }
}
@keyframes n-led {
  28%, 64% { stroke: #3ddc84; stroke-width: 3.6; }
  46% { stroke: #3ddc84; stroke-width: 1.6; }
}
.nav [data-root=board].play rect:nth-child(1) { animation-name: n-c1; }
.nav [data-root=board].play rect:nth-child(2) { animation-name: n-c2; animation-delay: .06s; }
.nav [data-root=board].play rect:nth-child(3) { animation-name: n-c3; animation-delay: .12s; }
@keyframes n-c1 {
  0%, 100% { height: 15px; }
  34% { height: 6px; }
  72% { height: 16.2px; }
}
@keyframes n-c2 {
  0%, 100% { height: 9.5px; }
  34% { height: 4.5px; }
  72% { height: 10.8px; }
}
@keyframes n-c3 {
  0%, 100% { height: 12px; }
  34% { height: 5px; }
  72% { height: 13.2px; }
}
.nav [data-root=terminal].play path:nth-child(1) { animation-name: n-chev; }
.nav [data-root=terminal].play path:nth-child(2) { stroke-dasharray: 100 200; animation-name: n-type; }
@keyframes n-chev {
  0%, 100% { transform: none; }
  30% { transform: translateX(-2.6px); }
  62% { transform: translateX(1.6px); }
}
@keyframes n-type {
  0%, 100% { stroke-dashoffset: 0; opacity: 1; }
  28% { stroke-dashoffset: 100; opacity: 1; }
  29%, 36% { stroke-dashoffset: 100; opacity: 0; }
  37% { stroke-dashoffset: 99; opacity: 1; }
  66% { stroke-dashoffset: 0; opacity: 1; }
  82% { opacity: .35; }
}
html.calm .nav :is(.play *, .hot, .arm) { animation: none !important; }
@media(prefers-reduced-motion:reduce) {
  .nav :is(.play *, .hot, .arm) { animation: none !important; }
}
/* What scrolls on under the dock fades out before its line: no box stands against it. */
.nav::before { content: ""; position: absolute; left: 0; right: 0; bottom: 100%; height: 30px; pointer-events: none; background: linear-gradient(to top, var(--fd), color-mix(in srgb, var(--fd) 86%, transparent) 38%, transparent); }
/* The dock's line, corners and rise in one stroke: drawn in pieces, it had gaps where they met. */
.nav > .dln { position: absolute; left: 0; top: 0; width: 100%; height: 24px; margin: 0; overflow: visible; pointer-events: none; }
.dln .gl { fill: var(--pk); }
.dln .ln { fill: none; stroke: var(--sc); stroke-width: 1.5; stroke-linejoin: round; }
.nav > .dl8 { position: absolute; left: 0; top: 0; width: 100%; height: 24px; margin: 0; overflow: visible; pointer-events: none; transition: opacity .45s ease; }
.nav > .dl8.am { opacity: 0; }
.dl8 path { fill: none; stroke-linejoin: round; }
#dk-page stop { stop-color: #e9efff; }
html[data-theme=light] #dk-page stop { stop-color: #141922; }
html[data-theme=light] .dl8 .wide { opacity: .6; }
/* What Delta hears, over the dock while its button is held: its foot stands on the foot of the page's own bar, which it covers. */
.talk { position: absolute; left: 14px; right: 14px; bottom: calc(111px + var(--safe-b)); z-index: 7; padding: 16px 18px; display: flex; flex-direction: column; gap: 10px; text-align: center; color: var(--strong); }
.talk .wv { display: flex; height: 26px; }
.talkbox { position: absolute; left: 14px; right: 14px; bottom: calc(111px + var(--safe-b)); z-index: 7; }
</style>
