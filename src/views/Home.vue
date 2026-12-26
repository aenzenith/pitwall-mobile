<script setup lang="ts">
// The Overview: the night road with what waits and what works on it, and over its foot the deck of
// what waits on the user. Below, a scroll away, the instruments and the agents on their way.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import Icon from "@pw/components/Icon.vue";
import AgentMark from "@pw/components/AgentMark.vue";
import Deck from "../parts/Deck.vue";
import RoadWords from "../parts/RoadWords.vue";
import { agentName, clock, count, percent, span, when } from "../lib/format";
import { t } from "../lib/i18n";
import { nextLap, reds, refills, waiting } from "../lib/night";
import { look, stir, type Toward } from "../lib/road";
import { ask, go, goRoot, now, view } from "../lib/store";
import { canvases, openCanvases, pastCanvases } from "../lib/canvas";
import type { FuelRow, SessionRow } from "../lib/types";
import { dismiss, megabytes, start, strip, update } from "../lib/update";
import { word } from "../lib/words";

const v = computed(() => view.value);

/* ---------- the head ---------- */
const projects = computed(() => v.value?.projects ?? []);
const working = computed(() => {
  const rows: { project: string; name: string; session: SessionRow; lead: Lead }[] = [];
  for (const p of projects.value) for (const s of p.sessions) if (s.state === "working" || s.state === "background") rows.push({ project: p.key, name: p.name, session: s, lead: lead(s.name, s.place, p.name) });
  return rows;
});
const running = computed(() => projects.value.filter((p) => p.server === "running" || p.server === "starting").length);
const crashed = computed(() => projects.value.filter((p) => p.server === "crashed"));
const title = computed(() => {
  const n = waiting.value.length;
  return !v.value ? t("home.title") : n ? t("night.waiting", { n, count: word(n) }) : t("home.calm");
});
const cap = (text: string): string => text.charAt(0).toLocaleUpperCase(document.documentElement.lang || undefined) + text.slice(1);
const sub = computed(() => {
  if (!v.value) return "";
  const a = working.value.length;
  const s = running.value;
  const agents = a ? t("night.agents", { n: a, count: word(a, true) }) : t("night.noAgents");
  const servers = s ? t("night.servers", { n: s, count: word(s, true) }) : t("night.noServers");
  return cap(t("night.both", { agents, servers }));
});

// A session's row leads with its name: "New session" while it has none; where it runs when the
// Mac sends no names (one from before them), the place then not said again beside the time.
type Lead = { text: string; faint: boolean; place: string | null };
const lead = (name: string | null | undefined, place: SessionRow["place"] | undefined, project: string): Lead => {
  if (name === undefined) return { text: place ? t(`place.${place}`) : project, faint: true, place: null };
  const short = place ? t(`placeShort.${place}`) : null;
  return name ? { text: name, faint: false, place: short } : { text: t("home.newSession"), faint: true, place: short };
};
// A session in a tab the phone may see opens there (a chat as a chat); any other, its project.
const open = (project: string, session: SessionRow) => {
  const tab = session.tab;
  if (tab !== null && (v.value?.tabs ?? []).some((each) => each.id === tab)) go("tab", { id: tab });
  else go("project", { key: project });
};

/** What comes next when nothing waits. */
const next = computed(() => {
  const refill = refills.value[0];
  const lap = nextLap.value;
  if (refill && (!lap || refill.at <= lap.next!)) return t("night.nextRefill", { agent: agentName(refill.agent), at: when(refill.at) });
  return lap ? t("night.nextLap", { name: lap.name, at: when(lap.next) }) : "";
});

/* ---------- the instruments ---------- */
/** An agent's account in use, by what is left of its nearer window; the week is the dial's shadow. */
const fuel = computed(() =>
  (["claude", "codex", "antigravity"] as const).flatMap((agent) => {
    const row: FuelRow | undefined = (v.value?.fuel ?? []).find((each) => each.agent === agent);
    const used = row?.session ?? row?.week;
    if (!row || used == null) return [];
    const at = row.session != null ? row.sessionRefill : row.weekRefill;
    return [{ agent, left: Math.max(0, Math.round(100 - used)), week: row.session != null && row.week != null ? Math.max(0, Math.round(100 - row.week)) : null, at }];
  }),
);
const day = ref<{ work: number; tokens: number; cost: number } | null>(null);
onMounted(async () => {
  const reply = await ask<{ rows: { work: number; tokens: number; cost: number }[] }>("day.get");
  if (reply) day.value = reply.rows.reduce((sum, row) => ({ work: sum.work + row.work, tokens: sum.tokens + row.tokens, cost: sum.cost + row.cost }), { work: 0, tokens: 0, cost: 0 });
});
const dots = computed(() => projects.value.filter((p) => p.server !== "stopped").slice(0, 10));
const runs = computed(() => (v.value?.runs ?? []).filter((run) => run.run !== "none" && !run.hidden));

/* ---------- the road under it ---------- */
const scroll = ref<HTMLElement | null>(null);
const head = ref<HTMLElement | null>(null);
const deck = ref<InstanceType<typeof Deck> | null>(null);
const words = ref(1);
const headFoot = ref(0);
let box: { h: number; head: number; tops: number[]; middles: number[]; calm: number } | null = null;
/** Where the cards stand, read when something of the page's size changed and never while it scrolls. */
function measure(): void {
  const el = scroll.value;
  if (!el) return;
  const down = el.scrollTop;
  const y = (node: Element | null | undefined): number => (node ? node.getBoundingClientRect().top + down : window.innerHeight * 0.6);
  const cards = [...el.querySelectorAll<HTMLElement>(".deck > .wc")];
  box = { h: Math.max(1, window.innerHeight), head: head.value ? head.value.getBoundingClientRect().bottom + down : 120, tops: cards.map(y), middles: cards.map((card) => card.offsetLeft + card.offsetWidth / 2), calm: y(el.querySelector(".solo")) };
  headFoot.value = Math.round(box.head);
  aim();
}
/** The camera puts now right over the card shown and the horizon under the head, and leans to the
 * card's lane; between two cards, between both. */
function aim(): void {
  const el = scroll.value;
  if (!el || !box) return;
  const down = el.scrollTop;
  words.value = down >= 110 ? 0 : Math.round(Math.max(0, 1 - down / 120) * 50) / 50;
  const rail = el.querySelector<HTMLElement>(".deck");
  let top = box.calm;
  let toward: Toward | null = null;
  if (rail && box.tops.length) {
    const mid = rail.scrollLeft + rail.clientWidth / 2;
    let i = 0;
    while (i < box.middles.length - 2 && mid > box.middles[i + 1]) i++;
    const f = box.middles.length < 2 ? 0 : Math.max(0, Math.min(1, (mid - box.middles[i]) / (box.middles[i + 1] - box.middles[i])));
    const mix = (a: number, b: number): number => a + (b - a) * f;
    const lane = (k: number): string => waiting.value[Math.min(k, waiting.value.length - 1)]?.project ?? "";
    top = mix(box.tops[i], box.tops[i + 1] ?? box.tops[i]);
    toward = { from: lane(i), to: lane(i + 1), at: f, pull: 0.08 };
  }
  const near = Math.max(0.27, (top - 34) / box.h);
  look({ near, horizon: Math.min(near - 0.15, box.head / box.h + 0.025), light: Math.max(0.12, 1 - down / 330) }, { moves: down < 340, fit: 0.9, toward });
}
function scrolled(): void {
  aim();
  stir(200);
}
let sized: ResizeObserver | null = null;
onMounted(() => {
  sized = new ResizeObserver(measure);
  if (scroll.value) sized.observe(scroll.value);
  for (const el of scroll.value?.querySelectorAll(".first, .hd") ?? []) sized.observe(el);
  void nextTick(measure);
});
onBeforeUnmount(() => sized?.disconnect());
// The deck gives way to the calm word and back in the same room: no size says so.
watch([() => waiting.value.length > 0, () => !!v.value], () => nextTick(measure));
/** The deck moved, or a card came, went or grew. */
let asked = 0;
function moved(): void {
  aim();
  if (!asked) asked = requestAnimationFrame(() => ((asked = 0), measure()));
}
</script>

<template>
  <RoadWords v-if="v" :shown="words" :top="headFoot" @card="(id) => deck?.show(id)" @session="open" @project="(key) => go('project', { key })" />
  <div ref="scroll" class="scrolls home" @scroll.passive="scrolled">
    <div class="first">
      <header ref="head" class="top hd hand">
        <div class="grow"><h1 class="ttl">{{ title }}</h1><p class="sub">{{ sub }}</p></div>
        <button type="button" data-h="btn" data-quiet data-cut="5" :aria-label="t('settings.title')" @click="go('settings')"><Icon name="settings" :size="22" /></button>
      </header>
      <section v-if="strip && update.latest" class="upd" data-h="card" data-cut="8">
        <span class="run-t"><Icon name="download" :size="19" /></span>
        <span class="tx"><strong>{{ t("update.title", { version: update.latest.version }) }}</strong><em>{{ t("update.stripMeta", { size: megabytes(update.latest.size) }) }}</em></span>
        <button type="button" data-h="btn" data-primary data-cut="5" @click="start">{{ t("update.button") }}</button>
        <button type="button" data-h="btn" data-quiet data-cut="5" :aria-label="t('update.dismiss')" @click="dismiss"><Icon name="close" :size="17" /></button>
      </section>
      <div class="gap"></div>
      <section v-if="!v" class="solo" data-h="pane" data-cut="16 5 16 5"><p class="p">{{ t("common.loading") }}</p></section>
      <Deck v-else-if="waiting.length" ref="deck" @move="moved" />
      <section v-else class="solo" data-h="pane" data-cut="16 5 16 5">
        <h2 class="h2">{{ t("night.open") }}</h2>
        <p class="p">{{ t("night.openHint") }}{{ next ? ` ${next}` : "" }}</p>
      </section>
    </div>

    <section v-if="v" class="inst" :aria-label="t('night.instruments')">
      <button type="button" class="it wide" data-h="card" data-cut="8" data-press @click="go('fuel')">
        <span v-for="row in fuel" :key="row.agent" class="dl"><span class="dial" data-h="dial" :data-v="row.left" :data-ghost="row.week ?? undefined" :data-tone="row.agent"></span><b>{{ percent(row.left) }}</b><AgentMark :agent="row.agent" :size="13" /></span>
        <span class="tx"><strong>{{ t("fuel.title") }}</strong><em v-for="row in fuel" :key="row.agent">{{ row.at ? t("night.refill", { agent: agentName(row.agent), at: when(row.at) }) : t("night.left", { agent: agentName(row.agent), pct: percent(row.left) }) }}</em><em v-if="!fuel.length">{{ t("fuel.none") }}</em></span>
      </button>
      <button type="button" class="it" data-h="card" data-cut="8" data-press @click="go('today')">
        <strong>{{ t("home.todayShort") }}</strong><em v-if="day">{{ day.work ? t("night.worked", { span: span(day.work * 60000) }) : t("night.noWork") }}</em><em v-if="day?.tokens" class="end">{{ t("home.todayLine", { tokens: count(day.tokens), cost: Math.round(day.cost) }) }}</em>
      </button>
      <button type="button" class="it" data-h="card" data-cut="8" data-press @click="goRoot('projects')">
        <strong>{{ t("home.servers") }}</strong><em :class="{ 'bad-t': crashed.length }">{{ crashed.length ? t("home.crashed", { name: crashed[0].name }) : t("home.serversLine", { n: running }) }}</em>
        <span v-if="dots.length" class="dots end"><i v-for="p in dots" :key="p.key" data-h="dot" :data-tone="p.server === 'crashed' ? 'bad' : p.server === 'running' ? 'run' : 'warn'"></i></span>
      </button>
      <button v-if="v.laps.jobs" type="button" class="it" data-h="card" data-cut="8" data-press @click="go('laps')">
        <strong>{{ t("home.laps") }}</strong><em><template v-if="v.laps.failed"><span class="bad-t">{{ t("home.lapsFailed", { n: v.laps.failed }) }}</span></template><template v-else-if="v.laps.unread">{{ t("home.lapsUnread", { n: v.laps.unread }) }}</template><template v-else>{{ v.laps.running ? t("night.lapsRun", { n: v.laps.running, all: v.laps.jobs }) : t("home.lapsLine", { n: v.laps.jobs }) }}</template></em>
        <span class="end barr" data-h="bar" :data-max="v.laps.jobs" :data-v="v.laps.running" :data-seg="Math.min(12, v.laps.jobs)" data-tone="lap"></span>
      </button>
      <button v-if="v.runs.length" type="button" class="it" data-h="card" data-cut="8" data-press @click="go('checkpoint')">
        <strong>{{ t("checkpoint.title") }}</strong><em :class="{ 'bad-t': reds.length }">{{ reds.length ? t("night.red", { n: reds.length }) : t("night.green") }}</em>
        <span class="dots end"><i v-for="run in runs.slice(0, 10)" :key="run.project" data-h="dot" :data-tone="run.run === 'failed' ? 'bad' : run.run === 'passed' ? 'run' : run.run === 'running' ? 'warn' : 'off'"></i></span>
      </button>
      <button v-if="canvases.length" type="button" class="it" data-h="card" data-cut="8" data-press @click="go('canvases')">
        <strong>{{ t("canvas.title") }}</strong><em><span v-if="openCanvases.length" class="claude-t">{{ t("canvas.rowWaiting", { n: openCanvases.length }) }}</span><template v-if="openCanvases.length && pastCanvases.length">, </template><template v-if="pastCanvases.length">{{ t("canvas.rowPast", { n: pastCanvases.length }) }}</template></em>
      </button>
    </section>

    <template v-if="working.length">
      <h2 class="gh in">{{ t("home.onRoad") }}</h2>
      <section class="bx in" data-h="card" data-cut="8">
        <div data-h="list">
          <button v-for="w in working" :key="w.session.handle" type="button" class="r" data-h="row" @click="open(w.project, w.session)">
            <span class="mk"><span data-h="dot" :data-tone="w.session.agent" data-state="work" :data-agent="w.session.agent"></span></span>
            <span class="tx"><span class="nm" :class="{ nofill: w.lead.faint }">{{ w.lead.text }}</span><span class="ln"><span class="pj">{{ w.name }}</span> · <span v-if="w.session.card" class="ci" :aria-label="w.session.card"><Icon name="board" :size="12" /></span>{{ t(`state.${w.session.state}`) }}</span></span>
            <span class="mt2"><span class="mt" :class="w.session.state === 'background' ? 'faint-t' : `${w.session.agent}-t`">{{ w.session.since ? clock(now - w.session.since) : "" }}</span><span v-if="w.lead.place" class="pl">{{ w.lead.place }}</span></span>
          </button>
        </div>
      </section>
    </template>
  </div>
</template>
