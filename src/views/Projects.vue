<script setup lang="ts">
import { computed, ref } from "vue";
import Icon from "@pw/components/Icon.vue";
import AgentMark from "@pw/components/AgentMark.vue";
import Conn from "../parts/Conn.vue";
import { ago, clock } from "../lib/format";
import { t } from "../lib/i18n";
import { go, now, view } from "../lib/store";
import type { ProjectRow, SessionRow } from "../lib/types";

const query = ref("");
const rows = computed(() => {
  const needle = query.value.trim().toLowerCase();
  const all = (view.value?.projects ?? []).filter((p) => !needle || p.name.toLowerCase().includes(needle));
  // What waits comes first, then the favourites, then the rest in the Mac's order.
  const rank = (p: ProjectRow): number => (p.sessions.some((s) => s.state === "permission" || s.state === "asking") ? 0 : p.favourite ? 1 : 2);
  return [...all].sort((a, b) => rank(a) - rank(b));
});
const runningCount = computed(() => (view.value?.projects ?? []).filter((p) => p.server === "running" || p.server === "starting").length);

const tone = (p: ProjectRow): string => (p.server === "running" || p.server === "starting" || p.server === "busy" ? "run" : p.server === "crashed" ? "bad" : "off");
const line = (p: ProjectRow): string => {
  const parts: string[] = [];
  if (p.server === "running") parts.push(t("project.running"), ...(p.port ? [`:${p.port}`] : []));
  else if (p.server === "crashed") parts.push(t("project.crashedAgo", { ago: ago(p.startedAt ?? 0, now.value) || t("time.now") }));
  else if (p.server === "starting") parts.push(t("project.starting"));
  else if (p.server === "busy") parts.push(t("project.server.busy"));
  else if (p.server === "stopping") parts.push(t("project.server.stopping"));
  else parts.push(t("project.stopped"));
  if (p.branch) parts.push(p.branch + (p.ahead ? ` ↑${p.ahead}` : "") + (p.behind ? ` ↓${p.behind}` : ""));
  return parts.join(" · ");
};
// The session shown at the row's end: what waits, else what works.
const lead = (p: ProjectRow): { s: SessionRow; text: string; cls: string } | null => {
  const ranked = [...p.sessions].sort((a, b) => order(a) - order(b));
  const s = ranked[0];
  if (!s) return null;
  if (s.state === "permission") return { s, text: t("projects.permission"), cls: `${s.agent}-t` };
  if (s.state === "asking") return { s, text: t("projects.asking"), cls: `${s.agent}-t` };
  if (s.state === "finished") return { s, text: t("projects.finished"), cls: "faint-t" };
  if (s.state === "working" || s.state === "background") return { s, text: s.since ? clock(now.value - s.since) : "", cls: `${s.agent}-t` };
  return null;
};
const order = (s: SessionRow): number => ({ permission: 0, asking: 1, finished: 2, working: 3, background: 4 }[s.state as string] ?? 9);
</script>

<template>
  <div class="top"><div class="grow"><div class="ttl">{{ t("projects.title") }}</div><div class="sub">{{ t("projects.sub", { n: view?.projects.length ?? 0 }) }} · {{ t("projects.subRun", { n: runningCount }) }}</div></div><Conn /></div>
  <div class="body scroll">
    <label data-h="field" class="fld" data-cut="5"><Icon name="search" :size="16" /><input v-model="query" :placeholder="t('projects.search')" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" /></label>
    <section data-h="card" data-cut="6" style="padding:4px 6px">
      <div data-h="list">
        <button v-for="p in rows" :key="p.key" type="button" class="r" data-h="row" style="min-height:54px" @click="go('project', { key: p.key })">
          <span class="mk"><span data-h="dot" :data-tone="tone(p)"></span></span>
          <span class="tx"><span class="nm">{{ p.name }}</span><span class="ln" :class="{ 'bad-t': p.server === 'crashed' }">{{ line(p) }}</span></span>
          <span v-if="lead(p)" style="display:flex;gap:6px;align-items:center" :class="lead(p)!.cls"><AgentMark :agent="lead(p)!.s.agent" :size="13" /><span class="mt" :class="lead(p)!.cls">{{ lead(p)!.text }}</span></span>
        </button>
        <p v-if="!rows.length" class="p s" style="padding:14px 10px">{{ t(view ? "projects.none" : "common.loading") }}</p>
      </div>
    </section>
  </div>
</template>
