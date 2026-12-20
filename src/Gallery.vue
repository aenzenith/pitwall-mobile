<script setup lang="ts">
import SBar from "./parts/SBar.vue";
import Home from "./screens/Home.vue";
import Onboard from "./screens/Onboard.vue";
import States from "./screens/States.vue";
import Waits from "./screens/Waits.vue";
import Projects from "./screens/Projects.vue";
import Board from "./screens/Board.vue";
import Laps from "./screens/Laps.vue";
import More from "./screens/More.vue";
import Delta from "./screens/Delta.vue";
import Notif from "./screens/Notif.vue";
import Mac from "./screens/Mac.vue";
import Terms from "./screens/Terms.vue";
import Update from "./screens/Update.vue";
const s = new URLSearchParams(location.search).get("s") || "home";
const map: Record<string, any> = {
  home: Home, "home-toast": Home, "home-calm": Home,
  welcome: Onboard, scan: Onboard, verify: Onboard, paired: Onboard, pairfail: Onboard, nolock: Onboard,
  locked: States, "locked-bio": States, connecting: States, unreachable: States, keymismatch: States, revoked: States, oldver: States,
  permission: Waits, bakar: Waits, stale: Waits, question: Waits, finished: Waits, confirm: Waits,
  projects: Projects, project: Projects, output: Projects,
  board: Board, card: Board, cardnew: Board, give: Board,
  laps: Laps, lap: Laps,
  fuel: More, checkpoint: More, today: More, settings: More,
  delta: Delta, notif: Notif, "notif-named": Notif,
  "mac-settings": Mac, "mac-pair": Mac,
  terms: Terms, "term-off": Terms, "term-new": Terms, "term-watch": Terms, "term-bio": Terms, "term-menu": Terms, "term-ended": Terms,
  "term-dialog": Terms, "term-write": Terms, "term-land": Terms, chat: Terms, "mac-term": Mac,
  "upd-y1": Update, "upd-y1-home": Update, "upd-y2": Update, "upd-y3": Update, "upd-cur": Update, "upd-checking": Update,
  "upd-get": Update, "upd-perm": Update, "upd-ready": Update, "upd-err-sign": Update, "upd-err-net": Update, "upd-oldver": States,
};
const C = map[s];
const mac = s.startsWith("mac-");
</script>
<template>
  <div v-if="mac" class="ph" style="font-size:13px"><component :is="C" :s="s" /></div>
  <div v-else class="ph" data-hroot="window" data-h="pane" data-cut="0">
    <SBar />
    <component :is="C" :s="s" />
  </div>
</template>
