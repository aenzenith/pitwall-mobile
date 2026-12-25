<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { agentName } from "../lib/format";
import type { Agent } from "@pw/lib/types";
import Icon from "@pw/components/Icon.vue";
import AgentMark from "@pw/components/AgentMark.vue";
import Confirm from "../parts/Confirm.vue";
import Sheet from "../parts/Sheet.vue";
import Mic from "../parts/Mic.vue";
import VoiceTake from "../parts/VoiceTake.vue";
import { t } from "../lib/i18n";
import { ask, boardProject, canManage, go, sign, toast, view } from "../lib/store";
import { joined, useVoice } from "../lib/voice";
import type { CardRow } from "../lib/types";

type Column = CardRow["column"];
const columns: Column[] = ["next", "work", "review", "done"];

const cards = ref<CardRow[]>([]);
const col = ref<Column>("next");
const pickProject = ref(false);
const adding = ref(false);
const giving = ref<CardRow | null>(null);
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
const list = computed(() => cards.value.filter((c) => c.column === col.value));
const counts = computed<Record<Column, number>>(() => ({ next: cards.value.filter((c) => c.column === "next").length, work: cards.value.filter((c) => c.column === "work").length, review: cards.value.filter((c) => c.column === "review").length, done: cards.value.filter((c) => c.column === "done").length }));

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

const label = (c: Column): string => (c !== "done" && counts.value[c] ? `${t(`board.col.${c}`)} ${counts.value[c]}` : t(`board.col.${c}`));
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
    col.value = "next";
    await load();
  }
  busy.value = false;
}

async function give(): Promise<void> {
  const c = giving.value;
  if (!c || busy.value) return;
  busy.value = true;
  const done = await sign("card.give", { id: c.id }, t(`board.giveTitle.${c.agent}`), c.title);
  busy.value = false;
  if (done) {
    giving.value = null;
    toast(t(`board.given.${c.agent}`));
    await load();
  }
}
</script>

<template>
  <div class="top">
    <div class="grow"><div class="ttl">{{ t("board.title") }}</div></div>
    <button type="button" data-h="field" data-cut="5" style="height:38px;gap:8px;color:var(--strong);font-size:14px;max-width:190px" @click="pickProject = true"><span data-h="dot" data-tone="run"></span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{{ current?.name ?? "—" }}</span><Icon name="chevron-down" :size="15" /></button>
    <button v-if="canManage" type="button" data-h="btn" data-primary data-cut="5" style="width:38px;height:38px;padding:0;flex:none" :aria-label="t('board.add')" @click="adding = true"><Icon name="plus" :size="17" /></button>
  </div>
  <div class="body scroll" style="gap:10px">
    <span data-h="seg" class="seg-wide" data-cut="5"><button v-for="c in columns" :key="c" type="button" :class="{ on: col === c }" :aria-pressed="col === c" @click="col = c">{{ label(c) }}</button></span>
    <button v-if="state === 'failed'" type="button" class="big wide" data-h="btn" data-cut="6" @click="again">{{ t("term.retry") }}</button>
    <p v-else-if="!list.length" class="p s" style="padding:14px 6px">{{ t(state === "read" || (view && !key) ? "board.empty" : "common.loading") }}</p>
    <section v-for="c in list" :key="c.id" data-h="card" data-press data-cut="6" class="pad col" style="gap:7px" @click="go('card', { id: c.id, project: key })">
      <div class="strong-t" style="font-weight:600;font-size:15px">{{ c.title }}</div>
      <p v-if="c.note" class="p s" style="display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">{{ c.note }}</p>
      <div style="display:flex;align-items:center;gap:8px;margin-top:4px">
        <span class="chip" :class="c.agent" style="height:24px;padding:0 8px" data-h="card" :data-tone="c.agent" data-cut="3"><AgentMark :agent="mark(c)" :size="12" />{{ who(c) }}</span>
        <span v-if="c.state === 'wait'" class="chip faint-t" style="height:24px;padding:0 8px;color:var(--faint)" data-h="card" data-cut="3"><Icon name="clock" :size="12" />{{ t("board.waits") }}</span>
        <span class="sp"></span>
        <button v-if="c.column === 'next'" type="button" data-h="btn" :data-primary="c.agent === 'claude' ? '' : undefined" :data-tone="c.agent" data-cut="5" style="height:36px" :disabled="!canManage" @click.stop="giving = c">{{ t(`board.give.${c.agent}`) }}</button>
      </div>
    </section>
  </div>

  <Sheet v-if="pickProject" @close="pickProject = false">
    <p class="h2">{{ t("board.pickProject") }}</p>
    <div data-h="list" data-stretch style="margin:0 -4px;max-height:50vh;overflow-y:auto">
      <button v-for="p in projects" :key="p.key" type="button" class="r" data-h="row" style="min-height:46px" @click="boardProject = p.key; pickProject = false"><span class="mk"><span data-h="dot" :data-tone="p.key === key ? 'run' : 'off'"></span></span><span class="tx"><span class="nm" style="font-size:14px">{{ p.name }}</span><span class="ln">{{ t("project.boardLine", { next: p.upNext, work: p.atWork, review: p.review }) }}</span></span></button>
    </div>
  </Sheet>

  <Sheet v-if="adding" top="120px" @close="adding = false">
    <div style="display:flex;align-items:center"><p class="h2" style="flex:1">{{ t("board.new") }}</p><span class="faint-t" style="font-size:13px">{{ current?.name }}</span></div>
    <label data-h="field" class="fld" data-cut="5"><input v-model="title" :placeholder="t('board.titleHint')" autocomplete="off" /></label>
    <label data-h="field" class="fld area" data-cut="5" style="min-height:110px"><textarea v-model="note" style="height:92px" :placeholder="t('board.noteHint')"></textarea></label>
    <VoiceTake v-if="voice.on.value" :voice="voice" />
    <label class="r" data-h="row" style="padding:4px 4px;min-height:44px"><span class="tx"><span class="nm" style="font-size:14px">{{ t("board.giveNow") }}</span></span><input v-model="giveNow" type="checkbox" role="switch" data-h="switch" /></label>
    <div class="row2">
      <Mic v-if="voice.on.value" :voice="voice" />
      <button type="button" class="big wide" data-h="btn" data-primary data-cut="6" :disabled="!title.trim() || busy" @click="add"><Icon name="shield" :size="17" />{{ t("board.addButton") }}</button>
    </div>
  </Sheet>

  <Confirm v-if="giving" :title="t(`board.giveAsk.${giving.agent}`)" :body="giving.title" :button="t(`board.giveButton.${giving.agent}`)" :tone="giving.agent" :busy="busy" @ok="give" @close="giving = null" />
</template>
