<script setup lang="ts">
// The dock's pages, side by side: a swipe goes to the next one and the page follows the finger. The
// box is one the kit snaps (`data-snap`), so a page's own row (the deck, the board's columns) takes
// the finger first and hands it on at its end. Only the page looked at is there; the one a swipe
// goes toward comes with the swipe and leaves once the box stands. A tap on the dock shows its page
// at once, as before.
import { nextTick, onBeforeUnmount, onMounted, ref, watch, type Component } from "vue";
import { KIT } from "@pw/lib/hud/kit";
import Home from "../views/Home.vue";
import Projects from "../views/Projects.vue";
import Board from "../views/Board.vue";
import Delta from "../views/Delta.vue";
import TerminalList from "../views/TerminalList.vue";
import { aside, behind } from "../lib/road";
import { goRoot, root, type Root } from "../lib/store";
import { away, between, lineAt, sliding } from "../lib/tabs";

defineProps<{ /** The keyboard is up: what is typed stays under the finger. */ fixed: boolean }>();

const VIEWS: Record<Root, Component> = { home: Home, projects: Projects, delta: Delta, board: Board, terminal: TerminalList };
const box = ref<HTMLElement | null>(null);
const line = ref<Root[]>(lineAt(root.value));
/** The pages that are there: the one looked at, and in a swipe the one beside it. */
const there = ref<ReadonlySet<Root>>(new Set([root.value]));

/** The box stands on the page looked at, with nothing seen of it: before the next frame. */
function stand(): void {
  const el = box.value;
  if (el) el.scrollLeft = line.value.indexOf(root.value) * el.clientWidth;
}
function rest(): void {
  window.clearTimeout(quiet);
  sliding.value = null;
  line.value = lineAt(root.value);
  there.value = new Set([root.value]);
  if (root.value !== "home") behind();
  aside(0);
}

let quiet = 0;
let down = false;
const REST = 140;
function scrolled(): void {
  const el = box.value;
  if (!el?.clientWidth) return;
  const { i, f } = between(el.scrollLeft / el.clientWidth, line.value.length);
  // Put on its page by `stand`, not swiped.
  if (!sliding.value && !f && line.value[i] === root.value) return;
  const from = line.value[i];
  const to = f ? line.value[i + 1] : from;
  if (!there.value.has(from) || !there.value.has(to)) there.value = new Set([...there.value, from, to]);
  sliding.value = { from, to, f };
  aside(away("home", sliding.value));
  const near = f > 0.5 ? to : from;
  if (near !== root.value) goRoot(near);
  window.clearTimeout(quiet);
  quiet = window.setTimeout(settle, REST);
}
/** Nothing moved for a while: the pages beside go, and a box left between two goes to the nearer. */
function settle(): void {
  const el = box.value;
  if (!el || !sliding.value || down) return;
  const at = line.value.indexOf(root.value);
  if (Math.abs(el.scrollLeft - at * el.clientWidth) > 1.5) {
    KIT.snapTo(el, at);
    quiet = window.setTimeout(settle, 400);
  } else rest();
}
/** The finger is told by what it went down on: that hears its lift even when it is gone from the page. */
function touched(event: TouchEvent): void {
  down = true;
  const target = event.target!;
  const up = (each: Event): void => {
    if ((each as TouchEvent).touches.length) return;
    down = false;
    target.removeEventListener("touchend", up);
    target.removeEventListener("touchcancel", up);
    if (!sliding.value) return;
    window.clearTimeout(quiet);
    quiet = window.setTimeout(settle, REST);
  };
  target.addEventListener("touchend", up);
  target.addEventListener("touchcancel", up);
}

// Another page by the dock, or by the back button: it stands there at once.
watch(root, (to) => {
  const now = sliding.value;
  if (now && (now.from === to || now.to === to) && away(to, now) <= 0.5) return;
  rest();
});
watch([root, line], () => sliding.value || stand(), { flush: "post" });

let sized: ResizeObserver | null = null;
onMounted(() => {
  stand();
  // The phone turned: the page stays.
  let width = box.value?.clientWidth ?? 0;
  sized = new ResizeObserver(() => {
    const now = box.value?.clientWidth ?? 0;
    if (now === width) return;
    width = now;
    rest();
    void nextTick(stand);
  });
  if (box.value) sized.observe(box.value);
});
onBeforeUnmount(() => {
  sized?.disconnect();
  window.clearTimeout(quiet);
  sliding.value = null;
  aside(0);
});
</script>

<template>
  <main ref="box" class="tabs" :class="{ fixed }" data-snap @scroll.passive="scrolled" @touchstart.passive="touched">
    <div v-for="each in line" :key="each" class="page" :class="`v-${each}`" :inert="each !== root" :data-hsteady="each !== root || sliding ? '' : undefined"><component :is="VIEWS[each]" v-if="there.has(each)" /></div>
  </main>
</template>
