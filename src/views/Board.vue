<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { KIT } from "@pw/lib/hud/kit";
import { agentName } from "../lib/format";
import type { Agent } from "@pw/lib/types";
import Icon from "@pw/components/Icon.vue";
import AgentMark from "@pw/components/AgentMark.vue";
import HoldButton from "../parts/HoldButton.vue";
import Sheet from "../parts/Sheet.vue";
import Mic from "../parts/Mic.vue";
import VoiceTake from "../parts/VoiceTake.vue";
import { lang, t } from "../lib/i18n";
import { calm } from "../lib/comfort";
import { ask, boardProject, canAnswer, canManage, go, sign, toast, view } from "../lib/store";
import { word } from "../lib/words";
import { joined, useVoice } from "../lib/voice";
import type { CardRow } from "../lib/types";

type Column = CardRow["column"];
const columns: Column[] = ["next", "work", "review", "done"];

const cards = ref<CardRow[]>([]);
const col = ref<Column>("next");
const pickProject = ref(false);
const adding = ref(false);
const title = ref("");
const note = ref("");
const giveNow = ref(false);
const busy = ref(false);
// The new card's mic: what is said goes into its note, never added by itself; the take goes with the sheet.
const voice = useVoice({ project: () => key.value, put: (text) => (note.value = joined(note.value, text)) });
watch(adding, (open) => {
  if (!open) voice.cancel();
});

const projects = computed(() => view.value?.projects ?? []);
const key = computed(() => boardProject.value && projects.value.some((p) => p.key === boardProject.value) ? boardProject.value : (projects.value.find((p) => p.upNext || p.atWork || p.review)?.key ?? projects.value[0]?.key ?? null));
const current = computed(() => projects.value.find((p) => p.key === key.value) ?? null);
const lists = computed(() => columns.map((column) => ({ column, cards: cards.value.filter((c) => c.column === column) })));

// The cards shown are of the project named over them: another's go as it is picked, and a reply
// that comes after the pick is dropped.
const state = ref<"reading" | "read" | "failed">("reading");
let reading = 0;
async function load(): Promise<void> {
  const of = key.value;
  if (!of) return;
  const mine = ++reading;
  const reply = await ask<{ cards: CardRow[] }>("board.list", { project: of });
  if (mine !== reading || of !== key.value) return;
  if (reply) {
    cards.value = reply.cards;
    state.value = "read";
  } else if (state.value === "reading") state.value = "failed";
}
function again(): void {
  state.value = "reading";
  void load();
}
onMounted(load);
watch(key, () => {
  cards.value = [];
  again();
});
// The Mac's counts moved (a card given, finished, moved): read the board again.
watch(() => [current.value?.upNext, current.value?.atWork, current.value?.review], load);

const count = (c: Column): number => lists.value.find((each) => each.column === c)?.cards.length ?? 0;
const sub = computed(() => {
  if (state.value !== "read") return "";
  const n = count("next");
  if (!n) return t("night.boardNone");
  const said = t("night.boardNext", { n, count: word(n, true) });
  return said.charAt(0).toLocaleUpperCase(lang.value) + said.slice(1);
});

/* ---------- the columns, side by side: only the buttons at the foot go through them ---------- */
const cols = ref<HTMLElement | null>(null);
const seg = ref<HTMLElement | null>(null);
function follow(): void {
  const box = cols.value;
  if (!box?.clientWidth) return;
  const at = columns[Math.max(0, Math.min(columns.length - 1, Math.round(box.scrollLeft / box.clientWidth)))];
  if (at !== col.value) col.value = at;
}
function show(c: Column): void {
  if (cols.value) KIT.snapTo(cols.value, columns.indexOf(c));
}
// The box changes its width (the phone turned): the column stays.
let sized: ResizeObserver | null = null;
onMounted(() => {
  sized = new ResizeObserver(() => {
    const box = cols.value;
    if (box) box.scrollLeft = columns.indexOf(col.value) * box.clientWidth;
  });
  if (cols.value) sized.observe(cols.value);
});
onBeforeUnmount(() => sized?.disconnect());
const mark = (c: CardRow): Agent => c.agent;
const who = (c: CardRow): string => agentName(c.agent);

async function add(): Promise<void> {
  if (!key.value || !title.value.trim() || busy.value) return;
  busy.value = true;
  const card = await sign<CardRow>("card.add", { project: key.value, title: title.value.trim(), note: note.value.trim() }, t("board.addTitle", { name: current.value?.name ?? "" }), title.value.trim().slice(0, 80));
  if (card) {
    if (giveNow.value) await sign("card.give", { id: card.id }, t(`board.giveTitle.${card.agent}`), card.title);
    title.value = note.value = "";
    giveNow.value = false;
    adding.value = false;
    await load();
    await nextTick();
    show("next");
  }
  busy.value = false;
}

/** Cards on their way to another column: faded until the board says so. */
const moving = ref<string | null>(null);
async function give(c: CardRow, from: HTMLElement): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  const done = await sign("card.give", { id: c.id }, t(`board.giveTitle.${c.agent}`), c.title);
  busy.value = false;
  if (!done) return;
  moving.value = c.id;
  const still = calm.value || KIT.still;
  const to = seg.value?.querySelectorAll("button")[1];
  if (!still && to && from.isConnected) KIT.comet(from, to, c.agent, undefined, { dur: 0.6, light: true });
  await new Promise((resolve) => window.setTimeout(resolve, still ? 0 : 560));
  if (to) KIT.light(to, c.agent);
  toast(t(`board.given.${c.agent}`));
  await load();
  moving.value = null;
}
async function finish(c: CardRow): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  const done = await sign("card.done", { id: c.id }, t("card.doneTitle"), c.title);
  busy.value = false;
  if (!done) return;
  toast(t("card.doneToast"));
  await load();
}
</script>

<template>
  <header class="top hand">
    <div class="grow"><h1 class="ttl">{{ t("board.title") }}</h1><p class="sub">{{ sub }}</p></div>
    <button type="button" class="pick" data-h="btn" data-cut="6" @click="pickProject = true"><span>{{ current?.name ?? "—" }}</span><Icon name="chevron-down" :size="17" /></button>
  </header>
  <div ref="cols" class="cols" @scroll.passive="follow">
    <section v-for="each in lists" :key="each.column" class="bcol" :aria-label="t(`board.col.${each.column}`)" :inert="each.column !== col">
      <button v-if="state === 'failed'" type="button" class="big wide" data-h="btn" data-cut="6" @click="again">{{ t("term.retry") }}</button>
      <p v-else-if="!each.cards.length" class="p none">{{ t(state === "read" || (view && !key) ? "board.empty" : "common.loading") }}</p>
      <article v-for="c in each.cards" :key="c.id" class="kc" :class="{ gone: moving === c.id }" data-h="card" data-cut="8">
        <button type="button" class="kb" @click="go('card', { id: c.id, project: key })"><strong>{{ c.title }}</strong><span v-if="c.note" class="p nt">{{ c.note }}</span></button>
        <footer class="hand">
          <span class="who"><AgentMark :agent="mark(c)" :size="15" />{{ who(c) }}<span v-if="c.state === 'wait'" class="wt"><Icon name="clock" :size="14" />{{ t("board.waits") }}</span></span>
          <HoldButton v-if="c.column === 'next' && canManage" :tone="c.agent" :disabled="busy" :held="t(`night.holdGive.${c.agent}`)" :tapped="t(`board.give.${c.agent}`)" :title="t(`board.giveAsk.${c.agent}`)" :body="c.title" @fire="(from) => give(c, from)" />
          <button v-else-if="c.column === 'review' && canAnswer" type="button" data-h="btn" data-cut="6" :disabled="busy" @click="finish(c)"><Icon name="check" :size="18" />{{ t("night.markDone") }}</button>
        </footer>
      </article>
    </section>
  </div>
  <div class="foot hand">
    <span ref="seg" data-h="seg" class="seg-wide grow" data-cut="6"><button v-for="c in columns" :key="c" type="button" :class="{ on: col === c }" :aria-pressed="col === c" @click="show(c)">{{ t(`board.col.${c}`) }}<b v-if="count(c)">{{ count(c) }}</b></button></span>
    <button v-if="canManage" type="button" class="ib" data-h="btn" data-primary data-cut="6" :aria-label="t('board.add')" @click="adding = true"><Icon name="plus" :size="21" /></button>
  </div>

  <Sheet v-if="pickProject" @close="pickProject = false">
    <p class="h2">{{ t("board.pickProject") }}</p>
    <div data-h="list" data-stretch style="margin:0 -4px;max-height:50vh;overflow-y:auto">
      <button v-for="p in projects" :key="p.key" type="button" class="r" data-h="row" style="min-height:46px" @click="boardProject = p.key; pickProject = false"><span class="mk"><span data-h="dot" :data-tone="p.key === key ? 'run' : 'off'"></span></span><span class="tx"><span class="nm" style="font-size:calc(var(--fs)*14px)">{{ p.name }}</span><span class="ln">{{ t("project.boardLine", { next: p.upNext, work: p.atWork, review: p.review }) }}</span></span></button>
    </div>
  </Sheet>

  <Sheet v-if="adding" top="120px" @close="adding = false">
    <div style="display:flex;align-items:center"><p class="h2" style="flex:1">{{ t("board.new") }}</p><span class="faint-t" style="font-size:calc(var(--fs)*13px)">{{ current?.name }}</span></div>
    <label data-h="field" class="fld" data-cut="5"><input v-model="title" :placeholder="t('board.titleHint')" autocomplete="off" /></label>
    <label data-h="field" class="fld area" data-cut="5" style="min-height:110px"><textarea v-model="note" style="height:92px" :placeholder="t('board.noteHint')"></textarea></label>
    <VoiceTake v-if="voice.on.value" :voice="voice" />
    <label class="r" data-h="row" style="padding:4px 4px;min-height:44px"><span class="tx"><span class="nm" style="font-size:calc(var(--fs)*14px)">{{ t("board.giveNow") }}</span></span><input v-model="giveNow" type="checkbox" role="switch" data-h="switch" /></label>
    <div class="row2">
      <Mic v-if="voice.on.value" :voice="voice" />
      <button type="button" class="big wide" data-h="btn" data-primary data-cut="6" :disabled="!title.trim() || busy" @click="add"><Icon name="shield" :size="17" />{{ t("board.addButton") }}</button>
    </div>
  </Sheet>

</template>
