<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import Icon from "@pw/components/Icon.vue";
import AgentMark from "@pw/components/AgentMark.vue";
import Conn from "../parts/Conn.vue";
import { ago, clock, count, percent, span } from "../lib/format";
import { t } from "../lib/i18n";
import { ask, go, goRoot, now, view } from "../lib/store";
import { canvases, isOpen, openCanvases, pastCanvases, waitingCanvases } from "../lib/canvas";
import type { SessionRow, WaitRow } from "../lib/types";
import { dismiss, megabytes, start, strip, update } from "../lib/update";

const v = computed(() => view.value);
const reds = computed(() => (v.value?.runs ?? []).filter((run) => run.run === "failed" && !run.hidden));
const total = computed(() => (v.value?.waits.length ?? 0) + waitingCanvases.value.length + reds.value.length);

const kindLine = (kind: string, tool: string | null): string => (kind === "permission" ? (tool ? t("home.permissionTool", { tool }) : t("home.permission")) : t(`home.kind.${kind}`));
const kindTone = (kind: string, agent: string): string => (kind === "permission" || kind === "question" ? `${agent}-t` : kind === "blocked" ? "warn-t" : "");

// A session's row leads with its name: "New session" while it has none; where it runs when the
// Mac sends no names (one from before them), the place then not said again beside the time.
type Lead = { text: string; faint: boolean; place: string | null };
const lead = (name: string | null | undefined, place: SessionRow["place"] | undefined, project: string): Lead => {
  if (name === undefined) return { text: place ? t(`place.${place}`) : project, faint: true, place: null };
  const short = place ? t(`placeShort.${place}`) : null;
  return name ? { text: name, faint: false, place: short } : { text: t("home.newSession"), faint: true, place: short };
};

const working = computed(() => {
  const rows: { project: string; name: string; session: SessionRow; lead: Lead }[] = [];
  for (const p of v.value?.projects ?? []) for (const s of p.sessions) if (s.state === "working" || s.state === "background") rows.push({ project: p.key, name: p.name, session: s, lead: lead(s.name, s.place, p.name) });
  return rows;
});

const waits = computed(() => {
  const place = (handle: string) => (v.value?.projects ?? []).flatMap((p) => p.sessions).find((s) => s.handle === handle)?.place;
  return (v.value?.waits ?? []).map((w: WaitRow) => ({ wait: w, lead: lead(w.name, place(w.handle), w.projectName) }));
});

// A session in a tab the phone may see opens there (a chat as a chat); any other, its project.
const open = (row: { project: string; session: SessionRow }) => {
  const tab = row.session.tab;
  if (tab !== null && (v.value?.tabs ?? []).some((each) => each.id === tab)) go("tab", { id: tab });
  else go("project", { key: row.project });
};

const running = computed(() => (v.value?.projects ?? []).filter((p) => p.server === "running" || p.server === "starting").length);
const crashed = computed(() => (v.value?.projects ?? []).filter((p) => p.server === "crashed"));

const fuel = computed(() => {
  const rows = v.value?.fuel ?? [];
  const first = (agent: string) => rows.find((row) => row.agent === agent);
  const list: { agent: "claude" | "codex" | "antigravity"; label: string; pct: number }[] = [];
  const claude = first("claude");
  const codex = first("codex");
  if (claude?.session != null) list.push({ agent: "claude", label: t("home.fuel.session"), pct: claude.session });
  if (claude?.week != null) list.push({ agent: "claude", label: t("home.fuel.week"), pct: claude.week });
  if (codex?.week != null) list.push({ agent: "codex", label: t("home.fuel.week"), pct: codex.week });
  const antigravity = first("antigravity");
  if (antigravity?.session != null) list.push({ agent: "antigravity", label: t("home.fuel.session"), pct: antigravity.session });
  if (antigravity?.week != null) list.push({ agent: "antigravity", label: t("home.fuel.week"), pct: antigravity.week });
  return list;
});
const fuelRead = computed(() => Math.max(0, ...(v.value?.fuel ?? []).map((row) => row.read ?? 0)));

// The day's figures: work is counted in minutes in the day's rows.
const day = ref<{ work: number; tokens: number; cost: number } | null>(null);
onMounted(async () => {
  const reply = await ask<{ rows: { work: number; tokens: number; cost: number }[] }>("day.get");
  if (reply) day.value = reply.rows.reduce((sum, row) => ({ work: sum.work + row.work, tokens: sum.tokens + row.tokens, cost: sum.cost + row.cost }), { work: 0, tokens: 0, cost: 0 });
});
</script>

<template>
  <div class="top">
    <div class="grow"><div class="ttl">{{ t("home.title") }}</div><div class="sub">{{ t("home.sub", { mac: v?.mac ?? "", n: v?.projects.length ?? 0 }) }}</div></div>
    <Conn />
    <button type="button" data-h="btn" data-quiet data-cut="4" style="width:40px;height:40px" :aria-label="t('settings.title')" @click="go('settings')"><Icon name="settings" :size="19" /></button>
  </div>
  <div class="body scroll">
    <section v-if="strip && update.latest" data-h="card" data-cut="6" style="display:flex;gap:10px;align-items:center;padding:8px 8px 8px 14px">
      <span class="run-t" style="display:flex"><Icon name="download" :size="18" /></span>
      <span style="flex:1;min-width:0"><span class="strong-t" style="font-weight:600;font-size:13.5px">{{ t("update.title", { version: update.latest.version }) }}</span><br /><span class="hint">{{ t("update.stripMeta", { size: megabytes(update.latest.size) }) }}</span></span>
      <button type="button" data-h="btn" data-primary data-cut="4" style="height:34px;padding:0 14px" @click="start">{{ t("update.button") }}</button>
      <button type="button" data-h="btn" data-quiet data-cut="4" style="width:34px;height:34px" :aria-label="t('update.dismiss')" @click="dismiss"><Icon name="close" :size="15" /></button>
    </section>
    <section v-if="!v" data-h="card" data-cut="6" class="pad"><p class="p s">{{ t("common.loading") }}</p></section>
    <section v-else-if="total" data-h="card" data-tone="claude" data-cut="6" class="pad" style="padding:8px 6px 6px">
      <div class="lbl" style="padding:4px 8px 6px"><span style="display:flex;gap:8px;align-items:center"><span data-h="dot" data-tone="claude" data-pulse></span>{{ t("home.waiting") }}</span><b>{{ total }}</b></div>
      <div data-h="list">
        <button v-for="{ wait: w, lead: l } in waits" :key="w.handle" type="button" class="r" data-h="row" @click="go('wait', { handle: w.handle })">
          <span class="mk"><AgentMark :agent="w.agent" :size="15" /></span>
          <span class="tx"><span class="nm" :class="{ nofill: l.faint }">{{ l.text }}</span><span class="ln"><span class="pj">{{ w.projectName }}</span> · <span :class="kindTone(w.kind, w.agent)">{{ kindLine(w.kind, w.tool) }}</span></span></span>
          <span class="mt2"><span class="mt">{{ ago(w.since, now) }}</span><span v-if="l.place" class="pl">{{ l.place }}</span></span>
        </button>
        <button v-for="c in waitingCanvases" :key="c.id" type="button" class="r" data-h="row" @click="go('canvas', { id: c.id })">
          <span class="mk" :class="`${c.agent}-t`"><Icon name="layout" :size="17" /></span>
          <span class="tx"><span class="nm">{{ c.title }}</span><span class="ln"><span class="pj">{{ c.projectName }}</span> · <span :class="isOpen(c) && c.questions ? `${c.agent}-t` : ''">{{ !isOpen(c) ? t("canvas.homeHeld") : c.questions ? t("canvas.homeDecides", { n: c.questions }) : t("canvas.homeLooks") }}</span></span></span>
          <span class="mt2"><span class="mt">{{ ago(c.at, now) }}</span><span class="pl">{{ t("canvas.place") }}</span></span>
        </button>
        <button v-for="run in reds" :key="run.project" type="button" class="r" data-h="row" @click="go('checkpoint')">
          <span class="mk bad-t"><Icon name="flag" :size="16" /></span>
          <span class="tx"><span class="nm">{{ run.projectName }}</span><span class="ln bad-t">{{ t("home.ciRed") }}</span></span>
        </button>
      </div>
    </section>
    <section v-else data-h="card" data-cut="6" class="pad" style="display:flex;gap:12px;align-items:center">
      <span class="run-t"><Icon name="check" :size="20" /></span>
      <div><div class="strong-t" style="font-weight:600">{{ t("home.calm") }}</div><p class="p s" style="margin-top:2px">{{ t("home.calmHint") }}</p></div>
    </section>

    <template v-if="working.length">
      <div class="lbl"><span>{{ t("home.onRoad") }}</span><b>{{ working.length }}</b></div>
      <section data-h="card" data-cut="6" style="padding:4px 6px">
        <div data-h="list">
          <button v-for="w in working" :key="w.session.handle" type="button" class="r" data-h="row" @click="open(w)">
            <span class="mk"><span data-h="dot" :data-tone="w.session.agent" data-state="work" :data-agent="w.session.agent"></span></span>
            <span class="tx"><span class="nm" :class="{ nofill: w.lead.faint }">{{ w.lead.text }}</span><span class="ln"><span class="pj">{{ w.name }}</span> · <span v-if="w.session.card" class="ci" :aria-label="w.session.card"><Icon name="board" :size="12" /></span>{{ t(`state.${w.session.state}`) }}</span></span>
            <span class="mt2"><span class="mt" :class="w.session.state === 'background' ? 'faint-t' : `${w.session.agent}-t`">{{ w.session.since ? clock(now - w.session.since) : "" }}</span><span v-if="w.lead.place" class="pl">{{ w.lead.place }}</span></span>
          </button>
        </div>
      </section>
    </template>

    <template v-if="fuel.length">
      <div class="lbl"><span>{{ t("home.fuel") }}</span><b>{{ ago(fuelRead, now) }}</b></div>
      <section data-h="card" data-cut="6" style="padding:8px 12px">
        <div v-for="(row, i) in fuel" :key="i" class="fuelrow"><span class="who"><AgentMark :agent="row.agent" :size="13" />{{ row.label }}</span><span data-h="bar" data-max="100" :data-v="Math.round(row.pct)" :data-tone="row.agent"></span><span class="v">{{ percent(row.pct) }}</span></div>
      </section>
    </template>

    <section data-h="card" data-cut="6" style="padding:2px 6px">
      <div data-h="list">
        <button type="button" class="r" data-h="row" style="min-height:46px" @click="goRoot('projects')"><span class="mk faint-t"><Icon name="server" :size="16" /></span><span class="tx"><span class="nm" style="font-size:13.5px">{{ t("home.servers") }}</span><span class="ln">{{ t("home.serversLine", { n: running }) }}<template v-if="crashed.length"> · <span class="bad-t">{{ t("home.crashed", { name: crashed[0].name }) }}</span></template></span></span><span class="chev"><Icon name="chevron" :size="16" /></span></button>
        <button v-if="canvases.length" type="button" class="r" data-h="row" style="min-height:46px" @click="go('canvases')"><span class="mk faint-t"><Icon name="layout" :size="16" /></span><span class="tx"><span class="nm" style="font-size:13.5px">{{ t("canvas.title") }}</span><span class="ln"><span v-if="openCanvases.length" class="claude-t">{{ t("canvas.rowWaiting", { n: openCanvases.length }) }}</span><template v-if="openCanvases.length && pastCanvases.length"> · </template><template v-if="pastCanvases.length">{{ t("canvas.rowPast", { n: pastCanvases.length }) }}</template></span></span><span class="chev"><Icon name="chevron" :size="16" /></span></button>
        <button v-if="v?.laps.jobs" type="button" class="r" data-h="row" style="min-height:46px" @click="go('laps')"><span class="mk lap-t"><Icon name="laps" :size="16" /></span><span class="tx"><span class="nm" style="font-size:13.5px">{{ t("home.laps") }}</span><span class="ln">{{ t("home.lapsLine", { n: v.laps.jobs }) }}<template v-if="v.laps.running"> · <span class="lap-t">{{ t("home.lapsRunning", { n: v.laps.running }) }}</span></template><template v-if="v.laps.unread"> · {{ t("home.lapsUnread", { n: v.laps.unread }) }}</template><template v-if="v.laps.failed"> · <span class="bad-t">{{ t("home.lapsFailed", { n: v.laps.failed }) }}</span></template></span></span><span class="chev"><Icon name="chevron" :size="16" /></span></button>
        <button type="button" class="r" data-h="row" style="min-height:46px" @click="go('today')"><span class="mk faint-t"><Icon name="clock" :size="16" /></span><span class="tx"><span class="nm" style="font-size:13.5px">{{ day ? t("home.today", { span: span(day.work * 60000) }) : t("home.todayShort") }}</span><span v-if="day" class="ln">{{ t("home.todayLine", { tokens: count(day.tokens), cost: Math.round(day.cost) }) }}</span></span><span class="chev"><Icon name="chevron" :size="16" /></span></button>
        <button v-if="(v?.runs.length ?? 0)" type="button" class="r" data-h="row" style="min-height:46px" @click="go('checkpoint')"><span class="mk faint-t"><Icon name="flag" :size="16" /></span><span class="tx"><span class="nm" style="font-size:13.5px">{{ t("checkpoint.title") }}</span><span class="ln">{{ t("home.runsLine", { red: reds.length, n: v?.runs.length ?? 0 }) }}</span></span><span class="chev"><Icon name="chevron" :size="16" /></span></button>
        <button type="button" class="r" data-h="row" style="min-height:46px" @click="go('fuel')"><span class="mk faint-t"><Icon name="gauge" :size="16" /></span><span class="tx"><span class="nm" style="font-size:13.5px">{{ t("fuel.title") }}</span></span><span class="chev"><Icon name="chevron" :size="16" /></span></button>
      </div>
    </section>
  </div>
</template>
