<script setup lang="ts">
// What waits on the user: a permission or a question (its dialog read off the tab's screen by the
// Mac, answered by the keys picked, with the dialog's fingerprint) or a finished turn (its last words,
// a reply). Nothing here is kept: the dialog lives in this page's memory until it closes.
import { computed, onBeforeUnmount, ref, watch } from "vue";
import Icon from "@pw/components/Icon.vue";
import type { Agent } from "@pw/lib/types";
import AgentMark from "@pw/components/AgentMark.vue";
import Back from "../parts/Back.vue";
import Lock from "../parts/Lock.vue";
import Mic from "../parts/Mic.vue";
import VoiceTake from "../parts/VoiceTake.vue";
import { ago } from "../lib/format";
import { t } from "../lib/i18n";
import { md } from "../lib/md";
import { back, canAnswer, go, lastErr, leaver, macTakesAll, markSeen, now, probe, sign, terminalRight, toast, view } from "../lib/store";
import ChatAsk from "../parts/ChatAsk.vue";
import { openCards, type ChatCard, type OpenCard } from "../lib/term";
import { joined, useVoice } from "../lib/voice";
import { readScreenAsk, type ScreenAsk, type ScreenRow } from "@pw/lib/screenAsk";
import type { ScreenDialog, WaitRow } from "../lib/types";

type Got = { handle: string; kind: "permission" | "question" | "finished" | "blocked"; agent: Agent; project: string; projectName: string; tool: string | null; tab: number | null; dialog: ScreenDialog | null; chat?: { tab: number; pending: OpenCard[] } | null; last: string | null };

const props = defineProps<{ handle: string }>();
const leave = leaver();
const got = ref<Got | null>(null);
const gone = ref(false);
/** The Mac didn't say what waits here (not that nothing does): it can be asked again. */
const failed = ref(false);
const stale = ref(false);
const sending = ref(false);
const picked = ref<number | null>(null);
const words = ref("");
const reply = ref("");
// The reply's mic: what is said goes into the box, never sent by itself.
const voice = useVoice({ project: () => got.value?.project, put: (text) => (reply.value = joined(reply.value, text)) });

const waiting = computed(() => (view.value?.waits ?? []).find((each) => each.handle === props.handle) ?? null);
const dlg = computed(() => got.value?.dialog ?? null);
// Which tab of a form is shown is drawn by its ground alone, which the rows don't carry: the first
// one not answered is taken for it (Claude Code moves on to it after each answer), its review once
// the review is up. What is answered is the question and the choices on the screen, checked by
// its print before a key is written, whichever tab it is.
const litGuess = (rows: string[]) => (row: number): string => {
  const named = (rows[row] ?? "").replace(/[←→]/g, "").split(/\s{2,}/).map((each) => each.trim()).filter(Boolean);
  if (rows.some((line) => /\bSubmit answers\b/.test(line))) return named.find((each) => /^✔\s*Submit$/.test(each)) ?? "";
  return named.find((each) => /^☐/.test(each)) ?? "";
};
// The Mac found the dialog; one up to 1.45.0 sends it without its foot.
const parsed = computed<ScreenAsk | null>(() => (dlg.value ? readScreenAsk(dlg.value.rows, got.value?.kind === "question", litGuess(dlg.value.rows), true) : null));
const barred = computed(() => new Set(dlg.value?.barred ?? []));
// What the phone can pick, and what it only shows: "always allow" and its kin are never picked from here.
// In a multiple choice the "Type something" row is the Mac's too: its words can't go with the boxes.
// A Mac before the phone's every answer (1.43.0) takes no words with a multiple choice's boxes.
const macOnly = (row: ScreenRow): boolean => barred.value.has(row.n) || (multi.value && isFree(row) && !macTakesAll.value);
const rows = computed<ScreenRow[]>(() => (parsed.value?.rows ?? []).filter((row) => !macOnly(row)));
const barredRows = computed<ScreenRow[]>(() => (parsed.value?.rows ?? []).filter(macOnly));
// A form of several questions or a review of answers is the Mac's; one question, single or multiple, is answered here.
// A form of several questions is answered a question at a time, its review last.
const answerable = computed(() => !!parsed.value);
const form = computed(() => (parsed.value?.tabs.length ?? 0) > 0);
const review = computed(() => !!parsed.value?.review);
/** A chat's card waiting here: answered as the chat answers it. */
const chatCard = computed<ChatCard | null>(() => openCards(got.value?.chat?.pending)[0] ?? null);
const multi = computed(() => !!dlg.value?.multi || !!parsed.value?.multi);
const freeN = computed(() => dlg.value?.free ?? parsed.value?.rows.find((row) => row.free)?.n ?? null);
const isFree = (row: ScreenRow): boolean => row.free || row.n === freeN.value;
// A plain one-time yes, by its whole label (a key's hint aside, "(y)", "(esc)", never other words in
// brackets): only the words the agents use for it, never a choice that keeps a rule or does
// something else.
const ONE_YES = new Set(["yes", "yes, proceed", "allow", "allow once", "yes, allow once"]);
const oneYes = (label: string): boolean =>
  ONE_YES.has(label.replace(/\s*\((?:[^()\s]|esc|enter|tab)\)\s*$/i, "").replace(/[.\s]+$/, "").trim().toLowerCase());
const yes = computed(() => {
  const first = rows.value.find((row) => !row.deny && !isFree(row));
  return first && oneYes(first.label) ? first : null;
});
const no = computed(() => rows.value.find((row) => row.deny) ?? null);
const tab = computed(() => got.value?.tab ?? null);
const agent = computed(() => got.value?.agent ?? "claude");

// The boxes of a multiple choice as the screen shows them, and the ones the user wants.
const ticked = ref<Set<number>>(new Set());
const startTicks = computed(() => new Set(rows.value.filter((row) => row.checked).map((row) => row.n)));
watch(
  () => dlg.value?.print,
  () => {
    picked.value = null;
    words.value = "";
    ticked.value = new Set(startTicks.value);
  },
  { immediate: true },
);

// Which wait of this session the Mac's view shows now: another of it (the next dialog, or the turn's
// end) is another to read. "" while it waits on nothing.
const wait = computed(() => {
  const w = waiting.value;
  return w ? [w.kind, w.tool ?? "", w.since, w.tab ?? ""].join("|") : "";
});
let read: string | null = null;
/** The wait whose last words are on the page. */
let shown: WaitRow | null = null;
let reading = 0;
let away = 0;
onBeforeUnmount(() => {
  reading = -1;
  window.clearTimeout(away);
});

function take(next: Got): void {
  got.value = next;
  gone.value = failed.value = false;
}

async function load(): Promise<void> {
  if (reading < 0) return;
  const mine = ++reading;
  read = wait.value;
  const asked = waiting.value;
  failed.value = false;
  const reply = await probe<Got>("wait.get", { handle: props.handle });
  if (mine !== reading) return;
  if (reply.data) {
    shown = asked;
    take(reply.data);
  } else if (reply.err === "gone") {
    gone.value = true;
    read = null;
  } else failed.value = true;
}

/** Follows the Mac's view: a wait that changed is read again, one dealt with is over. A dialog that
 * gives way to the next is gone for a moment, which is no end. */
function follow(): void {
  window.clearTimeout(away);
  if (!view.value || sending.value) return;
  if (wait.value) {
    if (wait.value !== read) void load();
  } else if (read) {
    away = window.setTimeout(() => {
      if (wait.value || sending.value || !view.value) return;
      gone.value = true;
      read = null;
    }, 700);
  }
}
watch(wait, follow);
// Read once the Mac's view is here: it names the sessions a `wait.get` may ask of.
watch(
  () => view.value !== null,
  (there) => {
    if (there && !got.value) void load();
  },
  { immediate: true },
);

/** The form's next question, once the tab has drawn it over the one of `print`. */
async function nextOf(print: string): Promise<void> {
  const mine = ++reading;
  for (const until = Date.now() + 4000; ; ) {
    await new Promise((resolve) => setTimeout(resolve, 300));
    if (mine !== reading) return;
    const reply = await probe<Got>("wait.get", { handle: props.handle });
    if (mine !== reading) return;
    const other = reply.data?.dialog && reply.data.dialog.print !== print;
    if (!other && Date.now() < until) continue;
    read = wait.value;
    if (reply.data) take(reply.data);
    else if (reply.err === "gone") gone.value = true;
    else failed.value = true;
    return;
  }
}

/** Signs `wait.answer` with the keys as tokens (see the protocol): "1".."9", "text:<words>", "esc", "submit". */
async function answer(keys: string[], detail: string): Promise<void> {
  const g = got.value;
  if (!g?.dialog || sending.value) return;
  sending.value = true;
  try {
    const done = await sign("wait.answer", { handle: props.handle, tab: g.dialog.tab, keys, print: g.dialog.print }, t("wait.answerTitle", { project: g.projectName }), detail);
    if (done) stale.value = false;
    if (done && form.value && !review.value) {
      await nextOf(g.dialog.print);
    } else if (done) {
      toast(t("wait.sent", { project: g.projectName }), "run", t("wait.trace"));
      leave();
    } else if (lastErr.value === "stale" || lastErr.value === "barred") {
      // A dialog that changed under the user's thumb: nothing was written, and the new one is shown.
      stale.value = true;
      await load();
    } else if (lastErr.value === "gone") {
      await load();
    }
    // Any other refusal (the fingerprint, the right, the guard) was told in a toast; the dialog stays as it was.
  } finally {
    sending.value = false;
    follow();
  }
}

// A permission shows its command, read off the dialog, when that command is all the dialog says
// of what is to be done; else it shows the dialog's own lines over its choices whole (rules and
// blank edge lines dropped), so nothing the Mac's print covers is left out of sight. Allow is
// offered only when the Mac saw the operation whole and the command was read uncut, or the
// dialog's top is on the screen and a line between its title and its first tip, reason or question
// names the operation itself: a path, a web address, a tool's call or a file. Anything else (a bare
// "Do you want to proceed?", a question that wrapped, a command whose start went off the screen) is
// allowed on the Mac: here only Deny and Esc (K3).
const FIRST_CHOICE = /^\s*([❯›>]\s*)?1\.\s+\S/;
const EDGE = /^[\s─━═╌┄┈╭╮╰╯]*$/;
const ASKED = /^(would you like|do you want|allow\b)/i;
const bodyLines = computed<string[]>(() => {
  if (got.value?.kind !== "permission") return [];
  // The frame's bars at a row's edges alone: one inside a command is the command's.
  const all = (dlg.value?.rows ?? []).map((row) => row.replace(/^(\s*)[│┃]/, "$1 ").replace(/\s*[│┃]\s*$/, "").replace(/\s+$/, ""));
  // Up to the dialog's own choices: the last run that starts at 1, as `readScreenAsk` takes it,
  // so a numbered list in the body (a plan, a tool's arguments) is shown whole.
  let end = all.length - 1;
  while (end >= 0 && !FIRST_CHOICE.test(all[end])) end--;
  const lines = (end >= 0 ? all.slice(0, end) : all).filter((row) => !row.trim() || !EDGE.test(row));
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  return lines;
});
// What the dialog says besides its title, its question, a tip and the agent's note.
const substance = computed<string[]>(() => {
  const note = parsed.value?.note ?? "";
  const lines = bodyLines.value.map((row) => row.trim()).filter(Boolean);
  // The question runs from its first words to its question mark, however it wrapped.
  const asked = lines.findIndex((text) => ASKED.test(text));
  let askedEnd = asked;
  while (askedEnd >= 0 && askedEnd < lines.length - 1 && !lines[askedEnd].endsWith("?")) askedEnd++;
  return lines.filter((text, at) => {
    if (at === 0 && text.split(/\s+/).length <= 3) return false; // the title ("Bash command"), or a fragment: safer unasked
    if (asked >= 0 && at >= asked && at <= askedEnd) return false;
    if (/^(tip|reason):/i.test(text)) return false;
    if (note && note.includes(text)) return false;
    return true;
  });
});
// The command alone tells it all: the lines the dialog shows besides it, put together, are the
// command and nothing more (Codex's fifth review: a second command under a blank row is not).
const flat = (text: string): string => text.replace(/\s+/g, " ").trim();
const commandAlone = computed(() => {
  const command = parsed.value?.command;
  return !!command && flat(substance.value.map((text) => text.replace(/^\$\s+/, "")).join(" ")) === flat(command);
});
// The lines that may name the operation: after the title, up to the first tip, reason or question,
// so a tip that wrapped or the question's own words never count for it (as the Mac reads them).
const evidence = computed<string[]>(() => {
  const lines = bodyLines.value.map((row) => row.trim()).filter(Boolean).slice(1);
  const stop = lines.findIndex((text) => /^(tip|reason):/i.test(text) || ASKED.test(text));
  return stop < 0 ? lines : lines.slice(0, stop);
});
const blindLines = computed<string[]>(() => (commandAlone.value ? [] : bodyLines.value));
const OPERATION = /https?:\/\/\S|(^|[\s'"(=])(~|\.{1,2})?\/[\w.@~-]|[\w-]\/[\w.-]|\b[\w-]+\.[a-z0-9]{1,8}\b|^[a-z_][\w.-]*( - [\w.-]+)?\(/i;
const RULE = /^\s*[─━═]{8,}\s*$/;
// The command whole: read, and not what was left of it once its start went off the screen.
const commandWhole = computed(() => !!parsed.value?.command && !parsed.value.command.startsWith("…"));
const topShown = computed(() => RULE.test(dlg.value?.rows[0] ?? ""));
const mayAllow = computed(
  () => got.value?.kind !== "permission" || (dlg.value?.seen !== false && (commandWhole.value || (topShown.value && evidence.value.some((line) => OPERATION.test(line))))),
);

const detail = computed(() => (parsed.value?.command || blindLines.value[0] || "").split("\n")[0].trim().slice(0, 80));
const allow = (): void => void (yes.value && mayAllow.value && answer([String(yes.value.n)], detail.value));
const deny = (): void => void (no.value && answer([String(no.value.n)], detail.value));
const stop = (): void => void answer(["esc"], parsed.value?.question.slice(0, 80) || detail.value);

const chosen = computed(() => rows.value.find((row) => row.n === picked.value) ?? null);
const freeRow = computed(() => rows.value.find((row) => isFree(row)) ?? null);
const freeOn = computed(() => (multi.value ? !!freeRow.value && ticked.value.has(freeRow.value.n) : !!chosen.value && isFree(chosen.value)));
const typed = computed(() => words.value.replace(/[\r\n]+/g, " ").trim());
const canSend = computed(() => {
  if (multi.value) return ticked.value.size > 0 && (!freeOn.value || !!typed.value);
  return !!chosen.value && (!isFree(chosen.value) || !!typed.value);
});
const tickN = computed(() => ticked.value.size);

function toggle(row: ScreenRow): void {
  const next = new Set(ticked.value);
  if (next.has(row.n)) next.delete(row.n);
  else next.add(row.n);
  ticked.value = next;
}

function sendChoice(): void {
  if (!canSend.value) return;
  const about = parsed.value?.question.slice(0, 80) ?? "";
  if (multi.value) {
    // One whole answer: a digit flips a box, so only the boxes that differ from the screen are pressed,
    // each once, and "submit" comes last.
    const keys: string[] = [];
    for (const row of rows.value) {
      if (!isFree(row) && ticked.value.has(row.n) !== startTicks.value.has(row.n)) keys.push(String(row.n));
    }
    // Its own words last, typed into their row: its digit, then the words.
    if (freeOn.value && freeRow.value) keys.push(String(freeRow.value.n), `text:${typed.value}`);
    keys.push("submit");
    void answer(keys, about);
    return;
  }
  const row = chosen.value!;
  void answer(isFree(row) ? [String(row.n), `text:${typed.value}`] : [String(row.n)], about);
}

async function answerChat(what: Record<string, unknown>, title: string, detail: string): Promise<void> {
  const g = got.value;
  const open = chatCard.value;
  if (!g?.chat || !open || sending.value) return;
  sending.value = true;
  try {
    const done = await sign("wait.answer", { handle: props.handle, tab: g.chat.tab, request: open.requestId, answer: what }, title, `${g.projectName}${detail ? ` · ${detail}` : ""}`);
    if (done) {
      toast(t("wait.sent", { project: g.projectName }), "run", t("wait.trace"));
      leave();
    } else if (["stale", "refused", "gone"].includes(lastErr.value ?? "")) {
      // The card was answered elsewhere, or went with its turn: what waits now is shown.
      await load();
    }
  } finally {
    sending.value = false;
    follow();
  }
}

/** A permission's other choices the phone may pick ("Yes, and don't ask again…"), by a Mac that takes them. */
const extras = computed<ScreenRow[]>(() => (got.value?.kind === "permission" && mayAllow.value ? rows.value.filter((row) => row !== yes.value && !row.deny && !isFree(row)) : []));
const reviewSend = computed(() => (review.value ? rows.value[0] ?? null : null));

async function sendReply(): Promise<void> {
  const text = reply.value.trim();
  if (!text || sending.value) return;
  sending.value = true;
  const done = await sign("session.reply", { handle: props.handle, text }, t("wait.replyTitle", { project: got.value?.projectName ?? "" }), text.slice(0, 80));
  sending.value = false;
  if (done) {
    toast(t("wait.replied"));
    leave();
  } else follow();
}

/** "Seen": the turn waits no more, here or on the Mac. The one read here, not one that came after it. */
function seenIt(): void {
  leave();
  if (shown) markSeen(shown);
}

const title = computed(() => got.value?.projectName ?? waiting.value?.projectName ?? "");
const sub = computed(() => {
  const g = got.value;
  if (!g) return "";
  return g.kind === "finished" ? t(`wait.finishedSub.${g.agent}`, { ago: ago(waiting.value?.since, now.value) }) : t(`wait.sub.${g.agent}`);
});
</script>

<template>
  <Back :title="title" :sub="sub" />
  <div v-if="gone" class="center"><span class="faint-t"><Icon name="check" :size="30" /></span><p class="p">{{ t("wait.gone") }}</p><button type="button" class="big" data-h="btn" data-cut="6" @click="back()">{{ t("common.back") }}</button></div>
  <div v-else-if="failed" class="center"><span class="faint-t"><Icon name="info" :size="30" /></span><p class="p">{{ t("wait.failed") }}</p><button type="button" class="big" data-h="btn" data-cut="6" @click="load">{{ t("term.retry") }}</button></div>
  <div v-else-if="!got" class="center"><p class="p">{{ t("common.loading") }}</p></div>

  <!-- A permission or a question in a tab of Pitwall's -->
  <div v-else-if="got.kind === 'permission' || got.kind === 'question'" class="body scroll">
    <section v-if="stale" data-h="card" data-tone="bad" data-cut="6" class="pad" style="display:flex;gap:10px">
      <span class="bad-t" style="margin-top:2px"><Icon name="info" :size="17" /></span>
      <div><div class="strong-t" style="font-weight:600">{{ t("wait.stale") }}</div><p class="p s" style="margin-top:3px">{{ t(`wait.staleHint.${agent}`) }}</p></div>
    </section>

    <template v-if="parsed && answerable">
      <section data-h="card" :data-tone="agent" data-cut="6" class="pad col" style="gap:10px">
        <div style="display:flex;align-items:center;gap:9px"><AgentMark :agent="agent" :size="16" /><span class="strong-t" style="font-weight:600;font-size:15.5px;flex:1">{{ got.kind === "question" ? t("wait.asks") : t("wait.permission") }}</span><span class="mt faint-t" style="font-size:12.5px">{{ ago(waiting?.since, now) }}</span></div>
        <div v-if="got.kind === 'permission' && got.tool" class="lbl" style="padding:2px 0 0"><span lang="en">{{ got.tool }}</span></div>
        <div v-if="got.kind === 'question' && form" class="lbl" style="padding:2px 0 0"><span>{{ review ? t("wait.form.review") : t("wait.form.step", { n: (parsed.tab ?? 0) + 1, all: parsed.tabs.length }) }}</span><b v-if="!review && parsed.header">{{ parsed.header }}</b></div>
        <p v-if="got.kind === 'question' && !review" class="p" style="color:var(--ink);font-size:15px">{{ parsed.question }}</p>
        <div v-if="review && parsed.answers.length" class="scr" data-h="screen">{{ parsed.answers.join("\n") }}</div>
        <div v-if="got.kind === 'permission' && commandAlone" class="scr" data-h="screen">{{ parsed.command }}</div>
        <div v-else-if="got.kind === 'permission' && blindLines.length" class="scr" data-h="screen">{{ blindLines.join("\n") }}</div>
        <p v-if="got.kind === 'permission' && !mayAllow" class="p s" style="color:var(--ink)">{{ t("wait.unreadable") }}</p>
        <p v-if="got.kind === 'permission' && parsed.note" class="p s" style="color:var(--soft)">{{ parsed.note }}</p>
        <p v-if="got.kind === 'question' && multi" class="hint" style="margin:0">{{ t("wait.multiHint") }}<template v-if="tickN"> · {{ t("wait.pickedN", { n: tickN }) }}</template></p>
        <div v-if="got.kind === 'question' && !review" data-h="list" style="margin:2px -6px 0">
          <div v-for="row in rows" :key="row.n" class="opt" data-h="row" data-press :data-sel="(multi ? ticked.has(row.n) : picked === row.n) ? 1 : undefined" @click="multi ? toggle(row) : (picked = row.n)">
            <span data-h="check" :aria-checked="multi ? ticked.has(row.n) : picked === row.n"></span>
            <span class="optx"><span>{{ isFree(row) ? t("wait.other") : row.label }}</span><span v-if="row.description && !isFree(row)" class="optd">{{ row.description }}</span></span>
          </div>
        </div>
        <label v-if="got.kind === 'question' && freeOn" data-h="field" class="fld" data-cut="5"><input v-model="words" :placeholder="t('wait.otherHint')" autocomplete="off" /></label>
        <div v-if="barredRows.length && canAnswer" class="col" style="gap:6px">
          <div data-h="list" style="margin:0 -6px">
            <button v-for="row in barredRows" :key="row.n" type="button" class="r barred" data-h="row" disabled style="min-height:44px"><span class="faint-t" style="display:flex"><Icon name="lock" :size="15" /></span><span class="tx"><span class="nm" style="font-weight:500;font-size:13.5px">{{ row.label }}</span></span><span class="mt">{{ macTakesAll ? t("wait.barred") : t("ask.newerShort") }}</span></button>
          </div>
          <p class="hint" style="margin:0">{{ macTakesAll ? t("wait.barredBlind") : t("ask.newer") }}</p>
        </div>
        <div class="enc"><Lock /><span>{{ t("wait.encrypted") }}</span></div>
      </section>
      <div class="sp"></div>
      <section v-if="!canAnswer" data-h="card" data-cut="6" class="pad" style="display:flex;gap:10px;margin-bottom:14px">
        <span class="faint-t" style="margin-top:2px"><Icon name="eye" :size="17" /></span>
        <p class="p s" style="color:var(--ink)">{{ t("wait.watchOnly") }}</p>
      </section>
      <template v-else-if="got.kind === 'permission'">
        <div class="col">
          <button v-if="yes && mayAllow" type="button" class="big wide" data-h="btn" data-primary :data-tone="agent" data-cut="6" :disabled="sending" @click="allow"><Icon name="shield" :size="17" />{{ t("wait.allowOnce") }}</button>
          <button v-for="row in extras" :key="row.n" type="button" class="big wide extra" data-h="btn" data-cut="6" :disabled="sending" @click="answer([String(row.n)], detail)">{{ row.label }}</button>
          <div class="row2">
            <button v-if="no" type="button" class="big" data-h="btn" data-cut="6" :disabled="sending" @click="deny">{{ t("wait.deny") }}</button>
            <button type="button" class="big" data-h="btn" data-cut="6" :disabled="sending" @click="stop">{{ t("wait.esc") }}</button>
          </div>
        </div>
        <p class="hint" style="padding:2px 4px 14px">{{ macTakesAll ? t("wait.permissionHintAll") : t("wait.permissionHint") }}</p>
      </template>
      <div v-else-if="review" class="row2" style="margin-bottom:16px">
        <button type="button" class="big" data-h="btn" data-cut="6" :disabled="sending" @click="stop">{{ t("wait.esc") }}</button>
        <button type="button" class="big" data-h="btn" data-primary :data-tone="agent" data-cut="6" :disabled="!reviewSend || sending" @click="reviewSend && answer([String(reviewSend.n)], '')"><Icon name="send" :size="16" />{{ t("wait.form.send") }}</button>
      </div>
      <div v-else class="row2" style="margin-bottom:16px">
        <button type="button" class="big" data-h="btn" data-cut="6" :disabled="sending" @click="stop">{{ t("wait.esc") }}</button>
        <button type="button" class="big" data-h="btn" data-primary :data-tone="agent" data-cut="6" :disabled="!canSend || sending" @click="sendChoice"><Icon name="send" :size="16" />{{ t("wait.sendAnswer") }}</button>
      </div>
    </template>

    <!-- A chat's card: answered here as the chat answers it -->
    <template v-else-if="chatCard">
      <section data-h="card" :data-tone="agent" data-cut="6" class="pad col" style="gap:10px">
        <ChatAsk :key="chatCard.requestId" :card="chatCard" :tone="agent" :can="canAnswer && !sending" :full="macTakesAll" @answer="answerChat" />
        <div class="enc"><Lock /><span>{{ t("wait.encrypted") }}</span></div>
      </section>
      <div class="sp"></div>
      <section v-if="!canAnswer" data-h="card" data-cut="6" class="pad" style="display:flex;gap:10px;margin-bottom:14px">
        <span class="faint-t" style="margin-top:2px"><Icon name="eye" :size="17" /></span>
        <p class="p s" style="color:var(--ink)">{{ t("wait.watchOnly") }}</p>
      </section>
    </template>

    <!-- A dialog the phone can't read -->
    <template v-else>
      <section data-h="card" :data-tone="agent" data-cut="6" class="pad col" style="gap:8px">
        <div style="display:flex;align-items:center;gap:9px"><AgentMark :agent="agent" :size="16" /><span class="strong-t" style="font-weight:600;font-size:15.5px;flex:1">{{ got.kind === "question" ? t("wait.asks") : t("wait.permission") }}</span><span class="mt faint-t" style="font-size:12.5px">{{ ago(waiting?.since, now) }}</span></div>
        <div v-if="got.tool" class="lbl" style="padding:2px 0 0"><span lang="en">{{ got.tool }}</span></div>
        <p class="p s" style="color:var(--ink)">{{ got.dialog ? t("wait.cantRead") : tab !== null && terminalRight !== "off" ? t("wait.inChat") : t("wait.onMac") }}</p>
      </section>
      <div class="sp"></div>
      <button v-if="tab !== null && terminalRight !== 'off'" type="button" class="big wide" data-h="btn" data-primary :data-tone="agent" data-cut="6" style="margin-bottom:16px" @click="go('tab', { id: tab })">{{ t("wait.openTab") }}</button>
    </template>
  </div>

  <!-- A finished turn -->
  <div v-else class="body scroll">
    <div class="lbl"><span>{{ got.kind === "blocked" ? t("wait.blocked") : t("wait.last") }}</span></div>
    <section data-h="card" data-cut="6" class="pad md"><div v-if="got.last" v-html="md(got.last)"></div><p v-else class="p">{{ t("wait.noLast") }}</p></section>
    <div class="sp"></div>
    <template v-if="canAnswer && got.kind === 'finished' && got.tab === null">
      <p class="hint" style="padding:0 4px 4px">{{ t("wait.elsewhere") }}</p>
      <button type="button" class="big wide" data-h="btn" data-cut="6" style="margin-bottom:14px" @click="seenIt">{{ t("wait.seen") }}</button>
    </template>
    <template v-else-if="canAnswer && got.kind === 'finished'">
      <label data-h="field" class="fld area" data-cut="5"><textarea v-model="reply" :placeholder="t('wait.replyHint')" autocomplete="off" autocapitalize="sentences"></textarea></label>
      <VoiceTake v-if="voice.on.value" :voice="voice" :tone="agent" />
      <div class="row2" style="margin-bottom:14px">
        <Mic v-if="voice.on.value" :voice="voice" />
        <button type="button" class="big" data-h="btn" data-cut="6" @click="seenIt">{{ t("wait.seen") }}</button>
        <button type="button" class="big" data-h="btn" data-primary :data-tone="agent" data-cut="6" :disabled="!reply.trim() || sending" @click="sendReply"><Icon name="send" :size="16" />{{ t("wait.reply") }}</button>
      </div>
    </template>
    <button v-else type="button" class="big wide" data-h="btn" data-cut="6" style="margin-bottom:14px" @click="seenIt">{{ t("wait.seen") }}</button>
  </div>
</template>
