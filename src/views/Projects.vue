<script setup lang="ts">
// The Mac's projects: what waits on the user first, then where an agent works, then the rest, each
// with its dev server a thumb away. The search stands at the foot, where the thumb is.
import { computed, ref } from "vue";
import Icon from "@pw/components/Icon.vue";
import AgentMark from "@pw/components/AgentMark.vue";
import Confirm from "../parts/Confirm.vue";
import { ago, clock } from "../lib/format";
import { t } from "../lib/i18n";
import { items, reds } from "../lib/night";
import { canManage, go, now, sign, view } from "../lib/store";
import type { ProjectRow, SessionRow } from "../lib/types";
import { word } from "../lib/words";

const query = ref("");
const all = computed(() => view.value?.projects ?? []);
const found = computed(() => {
  const needle = query.value.trim().toLocaleLowerCase();
  return all.value.filter((p) => !needle || p.name.toLocaleLowerCase().includes(needle));
});
const waiting = computed(() => new Set(items.value.map((item) => item.project)));
const works = (p: ProjectRow): boolean => p.sessions.some((s) => s.state === "working" || s.state === "background");
const groups = computed(() => {
  // A favourite before the others of its group, else the Mac's order.
  const some = (keep: (p: ProjectRow) => boolean): ProjectRow[] => found.value.filter(keep).sort((a, b) => Number(b.favourite) - Number(a.favourite));
  return [
    { key: "waits", title: t("night.group.waits"), rows: some((p) => waiting.value.has(p.key)) },
    { key: "road", title: t("home.onRoad"), rows: some((p) => !waiting.value.has(p.key) && works(p)) },
    { key: "rest", title: t("night.group.rest"), rows: some((p) => !waiting.value.has(p.key) && !works(p)) },
  ].filter((group) => group.rows.length);
});
const running = computed(() => all.value.filter((p) => p.server === "running" || p.server === "starting").length);
const sub = computed(() => {
  if (!view.value) return "";
  const n = running.value;
  return n ? t("night.projectsRun", { n, count: word(n) }) : t("night.projectsQuiet");
});

const on = (p: ProjectRow): boolean => p.server === "running" || p.server === "starting";
const changing = (p: ProjectRow): boolean => p.server === "busy" || p.server === "stopping" || p.server === "starting";
const tone = (p: ProjectRow): string => (on(p) || p.server === "busy" ? "run" : p.server === "crashed" ? "bad" : "off");
const serverLine = (p: ProjectRow): string => {
  if (p.server === "running" && p.port) return `${t("project.server.running")}, :${p.port}`;
  if (p.server === "crashed" && p.startedAt) return t("project.crashedAgo", { ago: ago(p.startedAt, now.value) });
  return t(`project.server.${p.server}`);
};
const branch = (p: ProjectRow): string => (p.branch ? p.branch + (p.ahead ? ` ↑${p.ahead}` : "") + (p.behind ? ` ↓${p.behind}` : "") : "");
// What the row says of its agents: what waits, else what works.
const ORDER: Partial<Record<SessionRow["state"], number>> = { permission: 0, asking: 1, finished: 2, working: 3, background: 4 };
const lead = (p: ProjectRow): { agent: SessionRow["agent"]; text: string; cls: string } | null => {
  const s = p.sessions.filter((each) => each.state in ORDER).sort((a, b) => ORDER[a.state]! - ORDER[b.state]!)[0];
  if (!s) return null;
  if (s.state === "working" || s.state === "background") return { agent: s.agent, text: s.since ? clock(now.value - s.since) : t(`state.${s.state}`), cls: `${s.agent}-t` };
  return { agent: s.agent, text: t(`state.${s.state}`), cls: s.state === "finished" ? "" : `${s.agent}-t` };
};

const red = computed(() => new Set(reds.value.map((run) => run.project)));

const stopping = ref<ProjectRow | null>(null);
const busy = ref<string | null>(null);
async function server(p: ProjectRow, verb: "start" | "stop"): Promise<void> {
  if (busy.value) return;
  busy.value = p.key;
  await sign(`server.${verb}`, { project: p.key }, t(`project.${verb}Title`, { name: p.name }), "", "server");
  busy.value = null;
  stopping.value = null;
}
</script>

<template>
  <header class="top"><div class="grow"><h1 class="ttl">{{ t("projects.title") }}</h1><p class="sub">{{ sub }}</p></div></header>
  <div class="body scroll lists">
    <template v-for="group in groups" :key="group.key">
      <h2 class="gh">{{ group.title }}</h2>
      <section class="bx" data-h="card" data-cut="8">
        <div data-h="list">
          <div v-for="p in group.rows" :key="p.key" class="pr hand" data-h="row">
            <button type="button" class="hit" @click="go('project', { key: p.key })">
              <span class="mk"><span data-h="dot" :data-tone="tone(p)"></span></span>
              <span class="tx"><strong>{{ p.name }}</strong><em :class="{ 'bad-t': p.server === 'crashed' }">{{ serverLine(p) }}</em><em v-if="branch(p) || lead(p) || red.has(p.key)">{{ branch(p) }}<template v-if="lead(p)"><template v-if="branch(p)"> · </template><span class="ld" :class="lead(p)!.cls"><AgentMark :agent="lead(p)!.agent" :size="12" />{{ lead(p)!.text }}</span></template><template v-if="red.has(p.key)"><template v-if="branch(p) || lead(p)"> · </template><span class="bad-t">{{ t("home.ciRed") }}</span></template></em></span>
            </button>
            <button v-if="canManage" type="button" class="ib" data-h="btn" data-cut="5" :data-tone="p.server === 'crashed' ? 'bad' : undefined" :disabled="changing(p) || busy === p.key" :aria-label="t(on(p) ? 'project.stopTitle' : 'project.startTitle', { name: p.name })" @click="on(p) ? (stopping = p) : server(p, 'start')"><Icon :name="on(p) ? 'stop' : p.server === 'crashed' ? 'restart' : 'play'" :size="18" /></button>
          </div>
        </div>
      </section>
    </template>
    <p v-if="!found.length" class="p" style="padding:14px 8px">{{ t(view ? "projects.none" : "common.loading") }}</p>
  </div>
  <div class="foot"><label data-h="field" class="fld grow" data-cut="6"><Icon name="search" :size="18" /><input v-model="query" type="search" enterkeyhint="search" :placeholder="t('projects.search')" :aria-label="t('projects.search')" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" /><button v-if="query" type="button" data-h="btn" data-quiet data-cut="4" :aria-label="t('common.close')" @click="query = ''"><Icon name="close" :size="16" /></button></label></div>
  <Confirm v-if="stopping" :title="t('project.stopAsk', { name: stopping.name })" :body="t('project.stopBody')" :button="t('project.stopButton')" tone="bad" :busy="!!busy" @ok="server(stopping!, 'stop')" @close="stopping = null" />
</template>
