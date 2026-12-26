<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onMounted, ref, watch } from "vue";
import { KIT } from "@pw/lib/hud/kit";
import DeltaTalk from "./parts/DeltaTalk.vue";
import Nav from "./parts/Nav.vue";
import Toasts from "./parts/Toasts.vue";
import Tabs from "./parts/Tabs.vue";
import Project from "./views/Project.vue";
import Output from "./views/Output.vue";
import Wait from "./views/Wait.vue";
import Card from "./views/Card.vue";
import Laps from "./views/Laps.vue";
import Lap from "./views/Lap.vue";
import Fuel from "./views/Fuel.vue";
import Checkpoint from "./views/Checkpoint.vue";
import Today from "./views/Today.vue";
import Settings from "./views/Settings.vue";
import Canvas from "./views/Canvas.vue";
import Canvases from "./views/Canvases.vue";
import Onboard from "./views/Onboard.vue";
import States from "./views/States.vue";
import UpdateSheet from "./parts/UpdateSheet.vue";
import { boot, current, goRoot, link, onboarding, ready, root } from "./lib/store";
import { followDelta } from "./lib/delta";
import { followRoad } from "./lib/night";
import { followWords } from "./lib/push";
import { behind, look } from "./lib/road";
import { sliding } from "./lib/tabs";
import { followUpdates, sheetUp } from "./lib/update";

// A tab's page carries the terminal, half of the app's code: it is read right after the first screen,
// and is there before anyone gets to a tab.
const tabPage = () => import("./views/TabView.vue");
const TabView = defineAsyncComponent({ loader: tabPage, delay: 0 });
onMounted(() => window.setTimeout(() => void tabPage(), 1200));

onMounted(boot);
followWords();
followUpdates();
followDelta();
followRoad();

const paired = computed(() => link.value.paired && !onboarding.value);
const up = computed(() => link.value.status === "up");
// The dock stands under the five roots and the pages that belong to them; a page that is written in or
// read whole has the screen to itself, and so does the keyboard.
const HOMES: readonly string[] = ["laps", "fuel", "today", "checkpoint", "canvases"];
const nav = computed(() => !keyboard.value && (!current.value || current.value.name === "project" || HOMES.includes(current.value.name)));

// The keyboard takes the page's height (`interactive-widget=resizes-content`): shorter by that much
// at the same width with a box in hand, it is up. Without one the window itself was made smaller (two
// apps side by side), and the dock stays.
const keyboard = ref(false);
let tallest = { width: window.innerWidth, height: window.innerHeight };
window.addEventListener("resize", () => {
  if (window.innerWidth !== tallest.width) tallest = { width: window.innerWidth, height: window.innerHeight };
  tallest.height = Math.max(tallest.height, window.innerHeight);
  const box = document.activeElement?.matches("input:not([type=checkbox]):not([type=radio]), textarea, [contenteditable=true]") ?? false;
  keyboard.value = box && tallest.height - window.innerHeight > 140;
});

const page = computed(() => {
  const route = current.value;
  const p = route?.params ?? {};
  // The dock's own pages lie side by side (parts/Tabs.vue).
  if (!route) return { component: Tabs, props: { fixed: keyboard.value }, key: root.value, tabs: true };
  switch (route.name) {
    case "project": return { component: Project, props: { keyName: p.key }, key: `project:${p.key}` };
    case "output": return { component: Output, props: { keyName: p.key }, key: `output:${p.key}` };
    case "wait": return { component: Wait, props: { handle: p.handle }, key: `wait:${p.handle}` };
    case "card": return { component: Card, props: { id: p.id, project: p.project ?? null }, key: `card:${p.id}` };
    case "laps": return { component: Laps, props: {}, key: "laps" };
    case "lap": return { component: Lap, props: { id: p.id }, key: `lap:${p.id}` };
    case "canvases": return { component: Canvases, props: {}, key: "canvases" };
    case "canvas": return { component: Canvas, props: { id: p.id }, key: `canvas:${p.id}` };
    case "fuel": return { component: Fuel, props: {}, key: "fuel" };
    case "checkpoint": return { component: Checkpoint, props: {}, key: "checkpoint" };
    case "today": return { component: Today, props: {}, key: "today" };
    case "settings": return { component: Settings, props: {}, key: "settings" };
    case "tab": return { component: TabView, props: { id: p.id }, key: `tab:${p.id}` };
    default: return { component: Tabs, props: { fixed: keyboard.value }, key: root.value, tabs: true };
  }
});
const navOn = computed(() => (current.value?.name === "project" ? "projects" : HOMES.includes(current.value?.name ?? "") ? "home" : root.value));

// The road is what the Overview and a project's page look at, and only the ground under the others.
// A page comes in lit by the kit; a terminal's doesn't, its screen stands at once.
const host = ref<HTMLElement | null>(null);
const shows = computed(() => (!ready.value ? "" : !paired.value ? "onboard" : up.value ? page.value.key : `state:${link.value.status}`));
watch(
  shows,
  (key) => {
    // A swipe brings its page itself: it came in with the finger, and the road follows that.
    if (sliding.value && page.value.tabs) return;
    if (key.startsWith("state:") || key === "onboard") look({ horizon: 0.3, near: 1.2, wide: 4.9, light: 0.4, side: 0 });
    else if (key !== "home" && !key.startsWith("project:")) behind();
    if (key.startsWith("tab:")) return;
    void nextTick(() => {
      const el = host.value?.querySelector(".page:not([inert])");
      if (el) KIT.enter(el, 0);
    });
  },
  { immediate: true },
);
</script>

<template>
  <div ref="host" class="ph" :class="{ kb: keyboard }" data-hroot="page" data-hclip>
    <template v-if="!ready"></template>
    <!-- The Mac's own, authenticated word that it removed this phone is told before the first-run flow starts again. -->
    <main v-else-if="!paired && link.status !== 'revoked'" class="page"><Onboard /></main>
    <main v-else-if="!up" class="page"><States :status="link.status" /></main>
    <template v-else>
      <Tabs v-if="page.tabs" v-bind="page.props" />
      <main v-else :key="page.key" class="page" :class="`v-${page.key.split(':')[0]}`"><component :is="page.component" v-bind="page.props" /></main>
      <DeltaTalk />
      <Nav v-if="nav" :on="navOn" @go="goRoot" />
    </template>
  </div>
  <!-- The update's sheet, over the app or the version screen; never over the lock or the first run. -->
  <UpdateSheet v-if="ready && sheetUp && paired && (up || link.status === 'version')" />
  <Toasts />
</template>
