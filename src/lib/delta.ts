// Delta's conversation as the phone holds it: the Mac's own (`delta.get`), what was sent from here and
// isn't in it yet, the acts Delta proposes and what the user ticked. One for the whole app, since the
// dock's Delta shows how it stands on every page and takes a question said into it anywhere. Memory
// alone: it goes with the link and with Delta's switch on the Mac.

import { computed, ref, shallowRef, watch } from "vue";
import type { DeltaMood } from "@pw/lib/assistant";
import { t } from "./i18n";
import { ask, link, now, sign, view } from "./store";
import type { DeltaAct } from "./types";
import { joined, type Voice } from "./voice";

export type Message = { role: "user" | "delta"; text: string; at: number };
export type Card = { id: string; acts: DeltaAct[] };
/** Sent from here and not in the Mac's conversation yet: shown at once under it. `after` is how many
 * of the user's messages with these very words it had before. */
type Sent = { text: string; at: number; after: number };

export const messages = ref<Message[]>([]);
export const cards = ref<Card[]>([]);
export const ticked = ref<Record<string, number[]>>({});
/** What is typed and not sent, kept while the user looks at another page. */
export const draft = ref("");
export const sending = ref(false);
/** The Mac answered at least once since the link came up. */
export const read = ref(false);
const mine = ref<Sent[]>([]);

export const deltaOn = computed(() => !!view.value?.delta);
const saidOf = (list: Message[], words: string): number => list.filter((each) => each.role === "user" && each.text.trim() === words).length;
export const talk = computed<Message[]>(() => [...messages.value, ...mine.value.map((each) => ({ role: "user" as const, text: each.text, at: each.at }))]);

/** Whether Delta is at work as the Mac says it; null from a Mac that doesn't (before 1.51.2). */
const told = ref<boolean | null>(null);
/** Delta is at work and no card of its waits on the user: the Mac's word, or a message still on its
 * way there. A Mac that doesn't say: the last message is the user's, and one left that long, its
 * turn perhaps over without a word, is no longer waited for. */
const PATIENCE = 5 * 60_000;
export const working = computed(() => {
  if (cards.value.length) return false;
  const fresh = (each?: { at: number }): boolean => !!each && now.value - each.at < PATIENCE;
  if (told.value !== null) return told.value || fresh(mine.value[mine.value.length - 1]);
  const last = talk.value[talk.value.length - 1];
  return last?.role === "user" && fresh(last);
});

/** The dock's radio (`parts/DeltaTalk`): it stands apart from the dock, so that what is being written
 * down goes on when the page changes under it. `held` while the button is pressed. */
export const radio = shallowRef<Voice | null>(null);
export const held = ref(false);

/** The Delta page is up. */
export const watching = ref(false);
/** An answer to something sent from here came while another page was up. */
const unseen = ref(false);
/** Something was sent from here and its answer is still to come: read on under any page. */
const awaited = ref(false);
export const mood = computed<DeltaMood>(() => (cards.value.length ? "ask" : working.value ? "think" : unseen.value ? "told" : "idle"));

let asking = false;
export async function load(): Promise<void> {
  if (asking) return;
  asking = true;
  const reply = await ask<{ messages: Message[]; cards: Card[]; working?: boolean }>("delta.get");
  asking = false;
  if (!reply || !deltaOn.value) return;
  const answers = (list: Message[]): number => list.filter((each) => each.role === "delta").length;
  if (awaited.value && !watching.value && answers(reply.messages) > answers(messages.value)) unseen.value = true;
  // The same conversation again redraws nothing.
  if (JSON.stringify(reply.messages) !== JSON.stringify(messages.value)) messages.value = reply.messages;
  if (JSON.stringify(reply.cards) !== JSON.stringify(cards.value)) cards.value = reply.cards;
  told.value = reply.working ?? null;
  mine.value = mine.value.filter((each) => saidOf(reply.messages, each.text) <= each.after);
  // Nothing is ticked for the user: each act is chosen on purpose, as the Mac's card asks it.
  for (const card of reply.cards) if (!ticked.value[card.id]) ticked.value[card.id] = [];
  read.value = true;
  if (!working.value && !mine.value.length) awaited.value = false;
}

/** Sends what the user wrote or said. What didn't go comes back into the box. */
export async function send(words: string): Promise<boolean> {
  const body = words.trim();
  if (!body) return false;
  // One is on its way still: this one waits in the box, never lost.
  if (sending.value) {
    draft.value = joined(draft.value, body);
    return false;
  }
  sending.value = true;
  const sent: Sent = { text: body, at: Date.now(), after: saidOf(talk.value, body) };
  mine.value = [...mine.value, sent];
  awaited.value = true;
  unseen.value = false;
  const done = await sign("delta.send", { text: body }, t("delta.sendTitle"), body.slice(0, 80));
  sending.value = false;
  if (done) {
    await load();
    return true;
  }
  mine.value = mine.value.filter((each) => each.at !== sent.at);
  draft.value = draft.value.trim() ? joined(body, draft.value) : body;
  return false;
}

export const has = (card: Card, n: number): boolean => (ticked.value[card.id] ?? []).includes(n);
export function flip(card: Card, n: number): void {
  const picked = ticked.value[card.id] ?? [];
  ticked.value[card.id] = picked.includes(n) ? picked.filter((each) => each !== n) : [...picked, n];
}
export async function run(card: Card): Promise<void> {
  const picked = ticked.value[card.id] ?? [];
  if (!picked.length || sending.value) return;
  sending.value = true;
  const done = await sign("delta.answer", { card: card.id, picked }, t("delta.answerTitle"), card.acts.filter((act) => picked.includes(act.n)).map((act) => act.text).join(" · ").slice(0, 80));
  sending.value = false;
  if (!done) return;
  awaited.value = true;
  await load();
}
export async function skip(card: Card): Promise<void> {
  if (await sign("delta.answer", { card: card.id, picked: [] }, t("delta.skipTitle"))) await load();
}

/** Once, as the app starts. Delta tells the phone nothing by itself: its conversation is read again
 * while its page shows, or while an answer to something sent from here is awaited. */
export function followDelta(): void {
  watch(watching, (on) => on && (unseen.value = false));
  const up = computed(() => link.value.status === "up" && deltaOn.value);
  watch(up, (on) => {
    if (on) return;
    messages.value = [];
    cards.value = [];
    ticked.value = {};
    mine.value = [];
    told.value = null;
    read.value = awaited.value = unseen.value = false;
  });
  watch(
    () => link.value.paired,
    (paired) => !paired && (draft.value = ""),
  );
  const reads = computed(() => up.value && (watching.value || awaited.value));
  watch(reads, (on) => on && void load(), { immediate: true });
  // An act that waits on the user may be answered on the computer: looked at now and then.
  window.setInterval(() => {
    if (up.value && !reads.value && cards.value.length && document.visibilityState === "visible") void load();
  }, 12_000);
  let timer: number | undefined;
  watch(
    () => (reads.value ? (working.value || mine.value.length ? 1500 : 3000) : 0),
    (every) => {
      window.clearInterval(timer);
      if (every) timer = window.setInterval(load, every);
    },
    { immediate: true },
  );
}
