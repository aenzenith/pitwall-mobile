<script setup lang="ts">
import { computed, onMounted } from "vue";
import Nav from "./parts/Nav.vue";
import Toasts from "./parts/Toasts.vue";
import Home from "./views/Home.vue";
import Projects from "./views/Projects.vue";
import Project from "./views/Project.vue";
import Output from "./views/Output.vue";
import Wait from "./views/Wait.vue";
import Board from "./views/Board.vue";
import Card from "./views/Card.vue";
import Laps from "./views/Laps.vue";
import Lap from "./views/Lap.vue";
import Fuel from "./views/Fuel.vue";
import Checkpoint from "./views/Checkpoint.vue";
import Today from "./views/Today.vue";
import Settings from "./views/Settings.vue";
import Delta from "./views/Delta.vue";
import Canvas from "./views/Canvas.vue";
import Canvases from "./views/Canvases.vue";
import Onboard from "./views/Onboard.vue";
import States from "./views/States.vue";
import TerminalList from "./views/TerminalList.vue";
import TabView from "./views/TabView.vue";
import UpdateSheet from "./parts/UpdateSheet.vue";
import { boot, current, goRoot, link, onboarding, ready, root } from "./lib/store";
import { followWords } from "./lib/push";
import { followUpdates, sheetUp } from "./lib/update";

onMounted(boot);
followWords();
followUpdates();

const paired = computed(() => link.value.paired && !onboarding.value);
const up = computed(() => link.value.status === "up");
// The bottom bar stands under the five roots and the two pages that belong to them.
const nav = computed(() => !current.value || current.value.name === "project" || current.value.name === "laps");

const page = computed(() => {
  const route = current.value;
  const p = route?.params ?? {};
  if (!route) {
    const roots = { home: [Home, {}], projects: [Projects, {}], terminal: [TerminalList, {}], board: [Board, {}], delta: [Delta, {}] } as const;
    const [component, props] = roots[root.value];
    return { component, props, key: root.value };
  }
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
    default: return { component: Home, props: {}, key: "home" };
  }
});
const navOn = computed(() => (current.value?.name === "project" ? "projects" : current.value?.name === "laps" ? "home" : root.value));
</script>

<template>
  <div class="ph" data-hroot="window" data-h="pane" data-edge="" data-cut="0">
    <template v-if="!ready"></template>
    <!-- The Mac's own, authenticated word that it removed this phone is told before the first-run flow starts again. -->
    <Onboard v-else-if="!paired && link.status !== 'revoked'" />
    <States v-else-if="!up" :status="link.status" />
    <template v-else>
      <component :is="page.component" :key="page.key" v-bind="page.props" />
      <Nav v-if="nav" :on="navOn" @go="goRoot" />
    </template>
  </div>
  <!-- The update's sheet, over the app or the version screen; never over the lock or the first run. -->
  <UpdateSheet v-if="ready && sheetUp && paired && (up || link.status === 'version')" />
  <Toasts />
</template>
