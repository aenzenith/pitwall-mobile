<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import Icon from "@pw/components/Icon.vue";
import AgentMark from "@pw/components/AgentMark.vue";
import Back from "../parts/Back.vue";
import Confirm from "../parts/Confirm.vue";
import { ago } from "../lib/format";
import { laneOf, standing } from "../lib/night";
import { look } from "../lib/road";
import { agentOf } from "../lib/term";
import { t } from "../lib/i18n";
import { boardProject, canManage, go, goRoot, now, project, sign, view } from "../lib/store";
import type { CommandRow } from "../lib/types";

const props = defineProps<{ keyName: string }>();
/** The kinds of a server's trouble the Mac sends (`registry::Issue::kind`), its own words never. */
const ISSUES = ["crashed", "error", "unresponsive"];
const p = computed(() => project(props.keyName));

// The page stands in the project's own lane: the road turns to it, its lights ahead.
standing.value = props.keyName;
onBeforeUnmount(() => standing.value === props.keyName && (standing.value = null));
const scroll = ref<HTMLElement | null>(null);
/** The page's own scroll, and where its first card stands: now is drawn right over that card. */
const down = ref(0);
const top = ref(230);
function measure(): void {
  const first = scroll.value?.querySelector(".srv");
  if (first && scroll.value) top.value = first.getBoundingClientRect().top + scroll.value.scrollTop;
}
let sized: ResizeObserver | null = null;
onMounted(() => {
  measure();
  sized = new ResizeObserver(measure);
  if (scroll.value) sized.observe(scroll.value);
});
onBeforeUnmount(() => sized?.disconnect());
watch(
  [() => laneOf(props.keyName), top, down],
  ([lane, card, scrolled]) => {
    const near = Math.max(0.2, (card - 22) / window.innerHeight);
    look({ horizon: near - 0.13, near, wide: 4, light: Math.max(0.2, 1 - scrolled / 220), foot: near + 160 / window.innerHeight }, { focus: lane < 0 ? null : props.keyName, moves: true, toward: { from: props.keyName, to: props.keyName, at: 0, pull: 1 } });
  },
  { immediate: true },
);

const tabs = computed(() => (view.value?.tabs ?? []).filter((tab) => tab.project === props.keyName));
const loose = computed(() => (p.value?.sessions ?? []).filter((s) => s.tab === null));
// Only a session that waits has a page of its own (`wait.get`).
const waits = (handle: string): boolean => (view.value?.waits ?? []).some((wait) => wait.handle === handle);
const run = computed(() => (view.value?.runs ?? []).find((r) => r.project === props.keyName) ?? null);
const up = computed(() => p.value?.server === "running" || p.value?.server === "starting");

// The Mac is starting, stopping or restarting it: no second order goes in meanwhile.
const changing = computed(() => p.value?.server === "busy" || p.value?.server === "stopping");
const sure = ref<"stop" | "restart" | null>(null);
const busy = ref(false);

async function server(verb: "start" | "stop" | "restart"): Promise<void> {
  busy.value = true;
  await sign(`server.${verb}`, { project: props.keyName }, t(`project.${verb}Title`, { name: p.value?.name ?? "" }), "", "server");
  busy.value = false;
  sure.value = null;
}

async function command(c: CommandRow, verb: "run" | "stop"): Promise<void> {
  await sign(`command.${verb}`, { project: props.keyName, id: c.id }, t(`project.command.${verb}Title`, { name: c.name, project: p.value?.name ?? "" }));
}

const state = (c: CommandRow): string => (c.status === "running" || c.status === "busy" ? t("project.command.running") : c.status === "failed" ? t("project.command.failed") : c.status === "ok" ? t("project.command.ok") : t("project.command.idle"));
const tone = (c: CommandRow): string => (c.status === "running" || c.status === "busy" ? "run" : c.status === "failed" ? "bad" : "off");

const sessionLine = (s: { state: string; tool: string | null; since: number | null }): string => (s.state === "permission" && s.tool ? t("home.permissionTool", { tool: s.tool }) : t(`state.${s.state}`)) + (s.since && (s.state === "idle" || s.state === "resting") ? ` · ${ago(s.since, now.value)}` : "");
const tabLine = (tab: { kind: string; state: string | null; tool: string | null }): string => `${t(`kind.${tab.kind}`)}${tab.state ? ` · ${tab.state === "permission" && tab.tool ? t("home.permissionTool", { tool: tab.tool }) : t(`state.${tab.state}`)}` : ""}`;
const runLine = computed(() => {
  const r = run.value;
  if (!r) return "";
  const parts: string[] = [];
  if (r.pull !== "none") parts.push(t(`checkpoint.pull.${r.pull}`));
  parts.push(t(`checkpoint.run.${r.run}`));
  return parts.join(" · ");
});
function openBoard(): void {
  boardProject.value = props.keyName;
  goRoot("board");
}
</script>

<template>
  <template v-if="p">
    <Back :title="p.name" :sub="[p.branch ? p.branch + (p.ahead ? ` ↑${p.ahead}` : '') + (p.behind ? ` ↓${p.behind}` : '') : '', p.changed ? t('project.changed', { n: p.changed }) : ''].filter(Boolean).join(' · ')" />
    <div class="lgap" aria-hidden="true"></div>
    <div ref="scroll" class="body scroll lists" @scroll.passive="down = Math.round(($event.target as HTMLElement).scrollTop)">
      <section class="srv" data-h="card" data-cut="8">
        <div class="svh"><span data-h="dot" :data-tone="up || changing ? 'run' : p.server === 'crashed' ? 'bad' : 'off'"></span><span class="tx"><strong>{{ t(`project.server.${p.server}`) }}</strong><em v-if="up && p.port">localhost:{{ p.port }}<template v-if="p.startedAt && now - p.startedAt >= 45000"> · {{ t("night.upFor", { ago: ago(p.startedAt, now) }) }}</template></em></span></div>
        <p v-if="p.issue && ISSUES.includes(p.issue)" class="p s bad-t">{{ t(`project.issue.${p.issue}`) }}</p>
        <div class="acts hand">
          <template v-if="up">
            <button type="button" data-h="btn" data-tone="bad" data-cut="6" :disabled="!canManage || busy || changing" @click="sure = 'stop'"><Icon name="stop" :size="17" />{{ t("project.stop") }}</button>
            <button type="button" data-h="btn" data-cut="6" :disabled="!canManage || busy || changing" @click="sure = 'restart'"><Icon name="restart" :size="17" />{{ t("project.restart") }}</button>
          </template>
          <button v-else type="button" data-h="btn" data-primary data-cut="6" :disabled="!canManage || busy || changing" @click="server('start')"><Icon name="play" :size="17" />{{ t("project.start") }}</button>
          <button type="button" data-h="btn" data-cut="6" @click="go('output', { key: keyName })"><Icon name="terminal" :size="17" />{{ t("project.output") }}</button>
        </div>
        <p v-if="!canManage" class="hint">{{ t("project.needManage") }}</p>
      </section>

      <template v-if="tabs.length || loose.length">
        <h2 class="gh">{{ t("night.inLane") }}</h2>
        <section class="bx" data-h="card" data-cut="8">
          <div data-h="list">
            <button v-for="tab in tabs" :key="tab.id" type="button" class="r" data-h="row" @click="go('tab', { id: tab.id })">
              <span class="mk"><AgentMark v-if="tab.kind !== 'shell'" :agent="agentOf(tab.kind) ?? 'claude'" :size="17" /><span v-else class="faint-t"><Icon name="terminal" :size="18" /></span></span>
              <span class="tx"><strong>{{ tab.name }}</strong><em :class="tab.state === 'permission' || tab.state === 'asking' ? `${agentOf(tab.kind) ?? 'claude'}-t` : ''">{{ tabLine(tab) }}</em></span>
              <span class="chev"><Icon name="chevron" :size="17" /></span>
            </button>
            <component :is="waits(s.handle) ? 'button' : 'div'" v-for="s in loose" :key="s.handle" :type="waits(s.handle) ? 'button' : undefined" class="r" data-h="row" @click="waits(s.handle) && go('wait', { handle: s.handle })">
              <span class="mk"><AgentMark :agent="s.agent" :size="17" /></span>
              <span class="tx"><strong>{{ s.name || t(`place.${s.place}`) }}</strong><em>{{ sessionLine(s) }}<template v-if="s.name"> · {{ t(`placeShort.${s.place}`) }}</template></em></span>
              <span v-if="waits(s.handle)" class="chev"><Icon name="chevron" :size="17" /></span>
            </component>
          </div>
        </section>
      </template>

      <template v-if="p.commands.length">
        <h2 class="gh">{{ t("project.commands") }}</h2>
        <section class="bx" data-h="card" data-cut="8">
          <div data-h="list">
            <div v-for="c in p.commands" :key="c.id" class="pr hand" data-h="row">
              <span class="hit"><span v-if="c.askFirst" class="mk faint-t"><Icon name="lock" :size="16" /></span><span v-else class="mk"><span data-h="dot" :data-tone="tone(c)"></span></span><span class="tx"><strong class="mono">{{ c.name }}</strong><em>{{ c.askFirst ? t("project.command.askFirst") : state(c) }}</em></span></span>
              <template v-if="!c.askFirst">
                <button v-if="c.status === 'running' || c.status === 'busy'" type="button" class="ib" data-h="btn" data-cut="5" :disabled="!canManage" :aria-label="t('project.command.stopTitle', { name: c.name, project: p.name })" @click="command(c, 'stop')"><Icon name="stop" :size="17" /></button>
                <button v-else type="button" class="ib" data-h="btn" data-cut="5" :disabled="!canManage" :aria-label="t('project.command.runTitle', { name: c.name, project: p.name })" @click="command(c, 'run')"><Icon name="play" :size="18" /></button>
              </template>
            </div>
          </div>
        </section>
      </template>

      <section class="bx last" data-h="card" data-cut="8">
        <div data-h="list">
          <button v-if="run" type="button" class="r" data-h="row" @click="go('checkpoint')"><span class="mk" :class="run.run === 'failed' ? 'bad-t' : 'run-t'"><Icon name="pull-request" :size="18" /></span><span class="tx"><strong>{{ t("checkpoint.title") }}</strong><em>{{ runLine }}</em></span><span class="chev"><Icon name="chevron" :size="17" /></span></button>
          <button type="button" class="r" data-h="row" @click="openBoard"><span class="mk faint-t"><Icon name="board" :size="18" /></span><span class="tx"><strong>{{ t("nav.board") }}</strong><em>{{ t("project.boardLine", { next: p.upNext, work: p.atWork, review: p.review }) }}</em></span><span class="chev"><Icon name="chevron" :size="17" /></span></button>
        </div>
      </section>
    </div>
    <Confirm v-if="sure" :title="t(sure === 'stop' ? 'project.stopAsk' : 'project.restartAsk', { name: p.name })" :body="t(sure === 'stop' ? 'project.stopBody' : 'project.restartBody')" :button="t(sure === 'stop' ? 'project.stopButton' : 'project.restartButton')" :tone="sure === 'stop' ? 'bad' : 'claude'" :busy="busy" @ok="server(sure!)" @close="sure = null" />
  </template>
  <template v-else-if="!view">
    <Back title="" />
    <div class="center"><p class="p">{{ t("common.loading") }}</p></div>
  </template>
  <template v-else>
    <Back :title="t('project.gone')" />
    <div class="center"><p class="p">{{ t("project.goneHint") }}</p></div>
  </template>
</template>
