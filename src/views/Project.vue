<script setup lang="ts">
import { computed, ref } from "vue";
import Icon from "@pw/components/Icon.vue";
import AgentMark from "@pw/components/AgentMark.vue";
import Back from "../parts/Back.vue";
import Confirm from "../parts/Confirm.vue";
import Conn from "../parts/Conn.vue";
import { ago } from "../lib/format";
import { agentOf } from "../lib/term";
import { t } from "../lib/i18n";
import { boardProject, canManage, go, goRoot, now, project, sign, view } from "../lib/store";
import type { CommandRow } from "../lib/types";

const props = defineProps<{ keyName: string }>();
/** The kinds of a server's trouble the Mac sends (`registry::Issue::kind`), its own words never. */
const ISSUES = ["crashed", "error", "unresponsive"];
const p = computed(() => project(props.keyName));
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
    <Back :title="p.name" :sub="[p.branch ? p.branch + (p.ahead ? ` ↑${p.ahead}` : '') + (p.behind ? ` ↓${p.behind}` : '') : '', p.changed ? t('project.changed', { n: p.changed }) : ''].filter(Boolean).join(' · ')"><Conn /></Back>
    <div class="body scroll" style="gap:9px">
      <section data-h="card" data-cut="6" class="pad col" style="gap:10px">
        <div style="display:flex;align-items:center;gap:9px"><span data-h="dot" :data-tone="up || changing ? 'run' : p.server === 'crashed' ? 'bad' : 'off'"></span><span class="strong-t" style="font-weight:600;flex:1">{{ t(`project.server.${p.server}`) }}</span><span v-if="p.port" class="mono faint-t" style="font-size:12px">localhost:{{ p.port }}</span></div>
        <p v-if="p.issue && ISSUES.includes(p.issue)" class="p s bad-t">{{ t(`project.issue.${p.issue}`) }}</p>
        <div class="row2">
          <template v-if="up">
            <button type="button" data-h="btn" data-cut="5" style="height:40px" :disabled="!canManage || busy || changing" @click="sure = 'restart'"><Icon name="restart" :size="15" />{{ t("project.restart") }}</button>
            <button type="button" data-h="btn" data-tone="bad" data-cut="5" style="height:40px" :disabled="!canManage || busy || changing" @click="sure = 'stop'"><Icon name="stop" :size="14" />{{ t("project.stop") }}</button>
          </template>
          <button v-else type="button" data-h="btn" data-primary data-cut="5" style="height:40px" :disabled="!canManage || busy || changing" @click="server('start')"><Icon name="play" :size="15" />{{ t("project.start") }}</button>
          <button type="button" data-h="btn" data-cut="5" style="height:40px" @click="go('output', { key: keyName })"><Icon name="terminal" :size="15" />{{ t("project.output") }}</button>
        </div>
        <p v-if="!canManage" class="hint">{{ t("project.needManage") }}</p>
      </section>

      <template v-if="p.commands.length">
        <div class="lbl"><span>{{ t("project.commands") }}</span></div>
        <section data-h="card" data-cut="6" style="padding:2px 6px">
          <div data-h="list">
            <div v-for="c in p.commands" :key="c.id" class="r" data-h="row" style="min-height:46px" :style="c.askFirst ? 'opacity:.7' : ''">
              <span v-if="c.askFirst" class="mk faint-t"><Icon name="lock" :size="14" /></span>
              <span v-else class="mk"><span data-h="dot" :data-tone="tone(c)"></span></span>
              <span class="tx"><span class="nm mono" style="font-size:13px">{{ c.name }}</span><span class="ln">{{ c.askFirst ? t("project.command.askFirst") : state(c) }}</span></span>
              <template v-if="!c.askFirst">
                <button v-if="c.status === 'running' || c.status === 'busy'" type="button" data-h="btn" data-quiet data-cut="4" style="width:36px;height:36px" :disabled="!canManage" :aria-label="t('project.stop')" @click="command(c, 'stop')"><Icon name="stop" :size="14" /></button>
                <button v-else type="button" data-h="btn" data-quiet data-cut="4" style="width:36px;height:36px" :disabled="!canManage" :aria-label="t('project.command.run')" @click="command(c, 'run')"><Icon name="play" :size="15" /></button>
              </template>
            </div>
          </div>
        </section>
      </template>

      <template v-if="tabs.length || loose.length">
        <div class="lbl"><span>{{ t("project.tabs") }}</span><b>{{ tabs.length }}</b></div>
        <section data-h="card" data-cut="6" style="padding:2px 6px">
          <div data-h="list">
            <button v-for="tab in tabs" :key="tab.id" type="button" class="r" data-h="row" style="min-height:46px" @click="go('tab', { id: tab.id })">
              <span class="mk"><AgentMark v-if="tab.kind !== 'shell'" :agent="agentOf(tab.kind) ?? 'claude'" :size="14" /><span v-else class="faint-t"><Icon name="terminal" :size="16" /></span></span>
              <span class="tx"><span class="nm" style="font-size:13.5px">{{ tab.name }}</span><span class="ln" :class="tab.state === 'permission' || tab.state === 'asking' ? `${agentOf(tab.kind) ?? 'claude'}-t` : ''">{{ tabLine(tab) }}</span></span>
              <span class="chev"><Icon name="chevron" :size="15" /></span>
            </button>
            <component :is="waits(s.handle) ? 'button' : 'div'" v-for="s in loose" :key="s.handle" :type="waits(s.handle) ? 'button' : undefined" class="r" data-h="row" style="min-height:46px" @click="waits(s.handle) && go('wait', { handle: s.handle })">
              <span class="mk"><AgentMark :agent="s.agent" :size="14" /></span>
              <span class="tx"><span class="nm" style="font-size:13.5px">{{ t(`place.${s.place}`) }}</span><span class="ln">{{ sessionLine(s) }}</span></span>
              <span v-if="waits(s.handle)" class="chev"><Icon name="chevron" :size="15" /></span>
            </component>
          </div>
        </section>
      </template>

      <section data-h="card" data-cut="6" style="padding:2px 6px">
        <div data-h="list">
          <button v-if="run" type="button" class="r" data-h="row" style="min-height:44px" @click="go('checkpoint')"><span class="mk" :class="run.run === 'failed' ? 'bad-t' : 'run-t'"><Icon name="pull-request" :size="16" /></span><span class="tx"><span class="nm" style="font-size:13.5px">{{ t("checkpoint.title") }}</span><span class="ln">{{ runLine }}</span></span><span class="chev"><Icon name="chevron" :size="15" /></span></button>
          <button type="button" class="r" data-h="row" style="min-height:44px" @click="openBoard"><span class="mk faint-t"><Icon name="board" :size="16" /></span><span class="tx"><span class="nm" style="font-size:13.5px">{{ t("nav.board") }}</span><span class="ln">{{ t("project.boardLine", { next: p.upNext, work: p.atWork, review: p.review }) }}</span></span><span class="chev"><Icon name="chevron" :size="15" /></span></button>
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
