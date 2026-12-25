<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import Icon from "@pw/components/Icon.vue";
import Spinner from "@pw/components/Spinner.vue";
import DeltaMark from "@pw/window/assistant/DeltaMark.vue";
import Mic from "../parts/Mic.vue";
import VoiceTake from "../parts/VoiceTake.vue";
import { t } from "../lib/i18n";
import { joined, useVoice } from "../lib/voice";
import { md } from "../lib/md";
import { ask, canManage, now, sign, view } from "../lib/store";
import type { DeltaAct } from "../lib/types";

type Message = { role: "user" | "delta"; text: string; at: number };
type Card = { id: string; acts: DeltaAct[] };

const messages = ref<Message[]>([]);
const cards = ref<Card[]>([]);
const ticked = ref<Record<string, number[]>>({});
const text = ref("");
const sending = ref(false);
// The bar's mic: what is said goes into the field, never sent by itself (no project: whisper is given no folder's name).
const voice = useVoice({ project: () => null, put: (said) => (text.value = joined(text.value, said)) });
const scroller = ref<HTMLElement | null>(null);
let timer: number | undefined;

const on = computed(() => !!view.value?.delta);

/** Sent from here and not in the Mac's conversation yet: shown at once under it. `after` is how many
 * of the user's messages with these very words it had before. */
type Sent = { text: string; at: number; after: number };
const mine = ref<Sent[]>([]);
const saidOf = (list: Message[], words: string): number => list.filter((each) => each.role === "user" && each.text.trim() === words).length;
const talk = computed<Message[]>(() => [...messages.value, ...mine.value.map((each) => ({ role: "user" as const, text: each.text, at: each.at }))]);

/** Whether Delta is at work as the Mac says it; null from a Mac that doesn't (before 1.51.2). */
const told = ref<boolean | null>(null);
/** Delta is at work and no card of its waits on the user: the Mac's word, or a message still on its
 * way there. A Mac that doesn't say: the last message is the user's, and one left that long, its
 * turn perhaps over without a word, is no longer waited for. */
const PATIENCE = 5 * 60_000;
const working = computed(() => {
  if (cards.value.length) return false;
  const fresh = (each?: { at: number }): boolean => !!each && now.value - each.at < PATIENCE;
  if (told.value !== null) return told.value || fresh(mine.value[mine.value.length - 1]);
  const last = talk.value[talk.value.length - 1];
  return last?.role === "user" && fresh(last);
});
const mood = computed(() => (cards.value.length ? "ask" : working.value ? "think" : "idle"));

async function toEnd(): Promise<void> {
  await nextTick();
  if (scroller.value) scroller.value.scrollTop = scroller.value.scrollHeight;
}

async function load(): Promise<void> {
  const reply = await ask<{ messages: Message[]; cards: Card[]; working?: boolean }>("delta.get");
  if (!reply) return;
  const grew = reply.messages.length !== messages.value.length || reply.cards.length !== cards.value.length;
  messages.value = reply.messages;
  told.value = reply.working ?? null;
  mine.value = mine.value.filter((each) => saidOf(reply.messages, each.text) <= each.after);
  cards.value = reply.cards;
  // Nothing is ticked for the user: each act is chosen on purpose, as the Mac's card asks it.
  for (const card of reply.cards) if (!ticked.value[card.id]) ticked.value[card.id] = [];
  if (grew) await toEnd();
}

// Delta tells the phone nothing by itself: its conversation is read again while this page shows and
// the Mac has it on (the page may open before the Mac's view says so).
// Oftener while its answer is awaited.
watch(on, (shown) => shown && void load(), { immediate: true });
watch(
  [on, working],
  ([shown, awaited]) => {
    window.clearInterval(timer);
    if (shown) timer = window.setInterval(load, awaited ? 1500 : 3000);
  },
  { immediate: true },
);
onBeforeUnmount(() => window.clearInterval(timer));

async function send(): Promise<void> {
  const body = text.value.trim();
  if (!body || sending.value) return;
  sending.value = true;
  const sent: Sent = { text: body, at: Date.now(), after: saidOf(talk.value, body) };
  mine.value = [...mine.value, sent];
  text.value = "";
  void toEnd();
  const done = await sign("delta.send", { text: body }, t("delta.sendTitle"), body.slice(0, 80));
  sending.value = false;
  if (done) return load();
  // It didn't go: back into the field, before what was typed meanwhile.
  mine.value = mine.value.filter((each) => each.at !== sent.at);
  text.value = text.value.trim() ? joined(body, text.value) : body;
}

const has = (card: Card, n: number): boolean => (ticked.value[card.id] ?? []).includes(n);
function flip(card: Card, n: number): void {
  const now = ticked.value[card.id] ?? [];
  ticked.value[card.id] = now.includes(n) ? now.filter((each) => each !== n) : [...now, n];
}
async function run(card: Card): Promise<void> {
  const picked = ticked.value[card.id] ?? [];
  if (!picked.length || sending.value) return;
  sending.value = true;
  const done = await sign("delta.answer", { card: card.id, picked }, t("delta.answerTitle"), card.acts.filter((act) => picked.includes(act.n)).map((act) => act.text).join(" · ").slice(0, 80));
  sending.value = false;
  if (done) await load();
}
async function skip(card: Card): Promise<void> {
  if (await sign("delta.answer", { card: card.id, picked: [] }, t("delta.skipTitle"))) await load();
}
</script>

<template>
  <div class="top">
    <DeltaMark :size="30" :state="mood" />
    <div class="grow"><div class="ttl" style="font-size:19px">Delta</div><div class="sub">{{ t("delta.sub") }}</div></div>
  </div>
  <div v-if="!view" class="center"><p class="p">{{ t("common.loading") }}</p></div>
  <div v-else-if="!on" class="center"><span class="faint-t"><Icon name="info" :size="34" /></span><p class="p">{{ t("delta.off") }}</p></div>
  <div v-else class="body" style="gap:10px">
    <div ref="scroller" class="col scrolly" style="flex:1;min-height:0;overflow-y:auto;gap:10px;scrollbar-width:none">
      <p v-if="!talk.length" class="p s" style="padding:14px 6px">{{ t("delta.empty") }}</p>
      <template v-for="(m, i) in talk" :key="i">
        <div v-if="m.role === 'user'" style="align-self:flex-end;max-width:80%;flex:none" data-h="card" data-cut="6" class="pad"><span style="color:var(--strong);white-space:pre-wrap">{{ m.text }}</span></div>
        <div v-else class="md" style="padding:2px 4px;flex:none" v-html="md(m.text)"></div>
      </template>
      <div v-if="working" class="working" role="status"><Spinner :size="13" />{{ t("delta.working") }}</div>
      <section v-for="card in cards" :key="card.id" data-h="card" data-tone="claude" data-cut="6" class="pad col" style="gap:6px;flex:none">
        <div class="strong-t" style="font-weight:600">{{ t("delta.wants") }}</div>
        <p class="hint" style="margin:0 0 2px">{{ t("delta.tickHint") }}</p>
        <div data-h="list" style="margin:0 -6px">
          <div v-for="act in card.acts" :key="act.n" class="opt" data-h="row" data-press style="align-items:flex-start;height:auto;min-height:44px;padding-block:8px" @click="flip(card, act.n)">
            <span data-h="check" :aria-checked="has(card, act.n)" style="margin-top:2px"></span>
            <div class="col" style="gap:5px;min-width:0;flex:1">
              <div style="color:var(--strong);overflow-wrap:anywhere">{{ act.text }}</div>
              <div class="mono faint-t" style="font-size:12px;overflow-wrap:anywhere"><span lang="en">{{ act.tool }}</span><template v-if="act.project"> · {{ act.project }}</template></div>
              <div v-if="act.detail" class="scr" data-h="screen" style="font-size:12px;overflow-wrap:anywhere">{{ act.detail }}</div>
            </div>
          </div>
        </div>
        <div class="row2" style="margin-top:4px"><button type="button" data-h="btn" data-cut="5" style="height:40px" :disabled="!canManage || sending" @click="skip(card)">{{ t("common.cancel") }}</button><button type="button" data-h="btn" data-primary data-tone="claude" data-cut="5" style="height:40px" :disabled="!canManage || sending || !(ticked[card.id] ?? []).length" @click="run(card)"><Icon name="shield" :size="15" />{{ t("delta.doSelected") }}</button></div>
      </section>
    </div>
    <VoiceTake v-if="canManage && voice.on.value" :voice="voice" />
    <div v-if="canManage" style="display:flex;gap:8px;align-items:center;flex:none">
      <label data-h="field" class="fld" data-cut="5" style="flex:1"><input v-model="text" :placeholder="t('delta.hint')" autocomplete="off" @keydown.enter="send" /></label>
      <Mic v-if="voice.on.value" :voice="voice" small />
      <button type="button" data-h="btn" data-primary data-cut="5" style="width:44px;height:44px;padding:0;justify-content:center" :disabled="!text.trim() || sending" :aria-label="t('common.send')" @click="send"><Icon name="send" :size="16" /></button>
    </div>
    <p v-else class="hint" style="padding:0 6px 4px">{{ t("delta.needManage") }}</p>
  </div>
</template>

<style scoped>
.working { flex: none; display: flex; align-items: center; gap: 8px; padding: 2px 4px; font-size: 13.5px; color: var(--muted); }
</style>
