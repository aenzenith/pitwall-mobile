<script setup lang="ts">
// A canvas: its page in front, in a web view of its own over the page's region here, and what it asks
// in a sheet under it (the user's pick, Y1). Once its answer is on its way, or for a phone that only
// watches, a page of its own says where it stands and what was decided or asked. Nothing is sent but by
// the button here.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import Icon from "@pw/components/Icon.vue";
import Back from "../parts/Back.vue";
import Lock from "../parts/Lock.vue";
import { answers, canvases, closePage, decision, draftOf, goPage, isOpen, keepSound, markPage, openLink, openPage, picked, pickRecommended, placePage, press, scrollPage, written, type Mark, type PageEvent } from "../lib/canvas";
import { lang, t } from "../lib/i18n";
import { canAnswer, canManage, holdBack, lastErr, leaver, probe, sign, tell, toast } from "../lib/store";
import { useSheetDrag } from "../lib/sheetDrag";
import type { CanvasOption, CanvasPick, CanvasQuestion, CanvasReply } from "../lib/types";

const props = defineProps<{ id: string }>();
const leave = leaver();

const row = computed(() => canvases.value.find((each) => each.id === props.id) ?? null);
const draft = computed(() => draftOf(props.id));
const questions = ref<CanvasQuestion[]>([]);
/** The asking the questions are of: an answer goes to it alone. */
const at = ref(0);
const open = computed(() => !!row.value && isOpen(row.value));
const deciding = computed(() => open.value && canAnswer.value);
const agent = computed(() => row.value?.agent ?? "claude");
const done = computed(() => questions.value.filter((each) => answers(each, draft.value.picks[each.id])).length);
const suggests = computed(() => questions.value.some((each) => each.recommended !== undefined));
/** The answer is on its way, or needs the user: said on a page of its own. */
const held = computed(() => !!row.value && ["dialog", "starting", "ended", "away", "unheard", "typed"].includes(row.value.stand));

const about = ref(held.value);
const sheet = ref(false);
const busy = ref(false);
const link = ref<string | null>(null);

// The canvas left the Mac's list.
watch(row, (now) => {
  if (!now) leave();
});
watch(held, (now) => {
  if (now) about.value = true;
});

/* ---------- the canvas's page ---------- */

const region = ref<HTMLElement | null>(null);
type State = "loading" | "drawn" | "gone" | "notHtml" | "tooBig" | "unguarded" | "died" | "old" | "failed";
const state = ref<State>("loading");
let word: string | null = null;
/** Counts the openings: what an earlier one says is nobody's. */
let turn = 0;
let gone = false;

async function load(tries = 0): Promise<void> {
  const mine = ++turn;
  link.value = null;
  state.value = "loading";
  shut();
  const reply = await probe<CanvasReply>("canvas.get", { id: props.id });
  if (gone || mine !== turn) {
    if (reply.data?.page) void tell("canvas.close", { page: reply.data.page });
    return;
  }
  if (!reply.data) {
    state.value = reply.err === "gone" ? "gone" : "failed";
    return;
  }
  at.value = reply.data.canvas.at;
  questions.value = reply.data.questions;
  // A past one asks nothing any more: what was decided for it stays to be read.
  if (questions.value.length) keepSound(questions.value, draft.value);
  if (!reply.data.page) {
    state.value = reply.data.refusal ?? "gone";
    return;
  }
  word = reply.data.page;
  try {
    await openPage(word, (event) => mine === turn && heard(event));
    // Left while it opened: it doesn't stay up over another page.
    if (gone) return closePage();
    if (mine === turn) place();
  } catch (error) {
    if (gone || mine !== turn) return;
    const why = String(error);
    // Back on the screen a moment ago: the system says so a little later.
    if (why.includes("hidden") && tries < 5) window.setTimeout(() => !gone && mine === turn && void load(tries + 1), 300);
    else state.value = why.includes("old") ? "old" : "failed";
  }
}

function shut(): void {
  closePage();
  if (word) void tell("canvas.close", { page: word });
  word = null;
}

function heard(event: PageEvent): void {
  if (event.t === "drawn") state.value = "drawn";
  else if (event.t === "ready") {
    mark();
    if (draft.value.y) scrollPage(draft.value.y);
  } else if (event.t === "scroll") {
    if (typeof event.y === "number" && Number.isFinite(event.y)) draft.value.y = Math.max(0, event.y);
  } else if (event.t === "link") {
    if (typeof event.url === "string" && /^https?:\/\//i.test(event.url)) link.value = event.url.slice(0, 2000);
  } else if (event.t === "pick") {
    const question = questions.value.find((each) => each.id === event.q);
    const option = question?.options?.find((each) => each.id === event.o);
    if (question && option && deciding.value && !busy.value) press(question, option, draft.value);
  } else if (event.t === "closed") {
    word = null;
    if (event.why === "gone" || event.why === "died") state.value = event.why;
    else {
      state.value = "loading";
      away = true;
      back();
    }
  }
}

// The canvas goes as the app leaves the screen, and comes again with it.
let away = false;
function back(): void {
  if (!away || document.visibilityState !== "visible") return;
  away = false;
  void load();
}

const marks = computed<Mark[]>(() => questions.value.flatMap((question) => (question.options ?? []).filter((option) => option.anchor).map((option) => ({ q: question.id, o: option.id, id: option.anchor!, pick: deciding.value, on: picked(question, option, draft.value) }))));
const mark = (): void => markPage(marks.value);
watch(marks, mark);

// The web view stands over everything here: it is placed on its region, and out of sight under a sheet
// of the app's own.
const covered = ref(false);
function place(): void {
  const box = region.value?.getBoundingClientRect();
  const visible = !!box && !about.value && !covered.value && state.value === "drawn" && box.height > 24;
  placePage({ x: box?.x ?? 0, y: box?.y ?? 0, width: box?.width ?? 0, height: box?.height ?? 0, visible });
}
const sized = new ResizeObserver(() => place());
watch(region, (now, before) => {
  if (before) sized.unobserve(before);
  if (now) sized.observe(now);
});
watch([about, covered, state, sheet, link], () => void nextTick(place));
const over = new MutationObserver(() => (covered.value = !!document.querySelector("#ov .sheet-dim")));

onMounted(() => {
  over.observe(document.getElementById("ov")!, { childList: true });
  document.addEventListener("visibilitychange", back);
  window.addEventListener("resize", place);
  void load();
});
onBeforeUnmount(() => {
  gone = true;
  over.disconnect();
  sized.disconnect();
  document.removeEventListener("visibilitychange", back);
  window.removeEventListener("resize", place);
  shut();
});
// Put up again by its agent: its page and its questions are read anew.
watch(() => row.value?.at, (now) => {
  if (now && at.value && now !== at.value) void load();
});

/* ---------- the sheet ---------- */

let release: (() => void) | null = null;
async function openSheet(): Promise<void> {
  if (!deciding.value) {
    about.value = true;
    return;
  }
  if (sheet.value) return;
  sheet.value = true;
  const letGo = await holdBack(() => {
    release = null;
    sheet.value = false;
  });
  if (gone || !sheet.value) letGo();
  else release = letGo;
}
/** Folds the sheet, and is over once its step of the back button is gone: a page left sooner than
 *  that would only take that step back. */
let folding: Promise<unknown> = Promise.resolve();
function closeSheet(): Promise<unknown> {
  sheet.value = false;
  const letGo = release;
  release = null;
  if (letGo) {
    folding = new Promise((resolve) => {
      window.addEventListener("popstate", resolve, { once: true });
      window.setTimeout(resolve, 300);
    });
    letGo();
  }
  return folding;
}
onBeforeUnmount(() => release?.());
// Its handle folds it with a tap or pulled down.
const sheetBox = ref<HTMLElement | null>(null);
const drag = useSheetDrag(sheetBox, () => void closeSheet());
const { sunk, held: dragging } = drag;
watch(sheet, () => (sunk.value = 0));
watch(deciding, (now) => {
  if (!now && sheet.value) void closeSheet();
});

// A field written in takes the whole room (the drawn kit follows a class, not `:focus`), the field at
// its top: not every web view makes room for the keyboard itself.
const typing = ref(false);
const isField = (each: EventTarget | null): each is HTMLElement => each instanceof HTMLTextAreaElement || each instanceof HTMLInputElement;
function onField(event: FocusEvent): void {
  const field = event.target;
  if (!isField(field)) return;
  typing.value = true;
  void nextTick(() => {
    const scroll = field.closest(".cvscroll");
    const at = field.closest(".cvq") ?? field.closest("label") ?? field;
    // Its own scroll alone: `scrollIntoView` moves the page under the sheet too.
    if (scroll) scroll.scrollTop += at.getBoundingClientRect().top - scroll.getBoundingClientRect().top;
  });
}
function offField(): void {
  window.setTimeout(() => {
    if (!isField(document.activeElement)) typing.value = false;
  });
}
watch(sheet, (now) => {
  if (!now) typing.value = false;
});
// The keyboard was put away with its field still held.
let tall = 0;
function onView(): void {
  const now = visualViewport?.height ?? 0;
  if (typing.value && now > tall + 120 && isField(document.activeElement)) document.activeElement.blur();
  tall = now;
}
onMounted(() => {
  tall = visualViewport?.height ?? 0;
  visualViewport?.addEventListener("resize", onView);
});
onBeforeUnmount(() => visualViewport?.removeEventListener("resize", onView));

function pick(question: CanvasQuestion, option: CanvasOption): void {
  press(question, option, draft.value);
  if (option.anchor && picked(question, option, draft.value)) goPage(option.anchor);
}
function setPick(question: CanvasQuestion, value: CanvasPick | undefined): void {
  if (value === undefined) delete draft.value.picks[question.id];
  else draft.value.picks[question.id] = value;
  draft.value.last = question.id;
}
const yesNo = (question: CanvasQuestion, value: boolean): void => setPick(question, draft.value.picks[question.id] === value ? undefined : value);

const figure = (value: number): string => value.toLocaleString(lang.value, { useGrouping: false, maximumFractionDigits: 6 });
/** A number as typed, `2,5` too, brought inside its bounds; nothing readable is no answer. */
function setNumber(question: CanvasQuestion, event: Event): void {
  const field = event.target as HTMLInputElement;
  const text = field.value.trim().replace(",", ".");
  const typed = text === "" ? Number.NaN : Number(text);
  const value = Number.isFinite(typed) ? Math.min(question.max ?? Number.MAX_SAFE_INTEGER, Math.max(question.min ?? -Number.MAX_SAFE_INTEGER, typed)) : undefined;
  setPick(question, value);
  field.value = value === undefined ? "" : figure(value);
}
const recommends = (question: CanvasQuestion, option: CanvasOption): boolean => (Array.isArray(question.recommended) ? question.recommended.includes(option.id) : question.recommended === option.id);
function recommendedWords(question: CanvasQuestion): string {
  const value = question.recommended;
  if (typeof value === "boolean") return t(value ? "canvas.yes" : "canvas.no");
  return typeof value === "number" ? [figure(value), question.unit].filter(Boolean).join(" ") : String(value ?? "");
}
/** What was decided, in words; null: nothing. */
function said(question: CanvasQuestion): string | null {
  const value = draft.value.picks[question.id];
  if (!answers(question, value)) return null;
  if (typeof value === "boolean") return t(value ? "canvas.yes" : "canvas.no");
  if (typeof value === "number") return [figure(value), question.unit].filter(Boolean).join(" ");
  if (question.type === "text") return String(value).trim();
  return (Array.isArray(value) ? value : [value]).map((id) => question.options?.find((option) => option.id === id)?.label ?? id).join(", ");
}

/** The bar's line: how many are decided, and the last one. */
const line = computed(() => {
  if (!row.value) return "";
  if (!open.value) return row.value.stand === "past" || row.value.stand === "sent" ? t(row.value.answered ? "canvas.answered" : "canvas.notAnswered") : t("canvas.held");
  if (!questions.value.length) return t("canvas.noQuestions");
  if (!canAnswer.value) return t("canvas.count", { n: questions.value.length });
  const last = questions.value.find((each) => each.id === draft.value.last);
  const words = last && said(last);
  return `${done.value} / ${questions.value.length} · ${words ? `${last.title ?? last.question}: ${words}` : t("canvas.lookFirst")}`;
});
const told = computed(() => written(draft.value));

/* ---------- the way of the answer ---------- */

async function send(): Promise<void> {
  if (!row.value || busy.value) return;
  // A number half typed is taken in first: its change comes with the blur.
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  if (!written(draft.value)) return toast(t("canvas.nothing"), "warn");
  busy.value = true;
  const reply = await sign<{ stand: string }>("canvas.send", { id: props.id, at: at.value, decision: decision(draft.value) }, t(`canvas.send.${agent.value}`), row.value.title, "canvas");
  busy.value = false;
  if (!reply) {
    // Answered elsewhere, or put up again: what it asks now is read.
    if (lastErr.value === "stale" && !gone) void load();
    return;
  }
  await closeSheet();
  if (gone) return;
  if (reply.stand === "sent" || reply.stand === "dialog" || reply.stand === "starting") {
    toast(t(reply.stand === "sent" ? "canvas.sentToast" : `canvas.stand.${reply.stand}.${agent.value}`));
    leave();
  } else if (reply.stand === "failed") {
    toast(t("canvas.stand.failed"), "bad");
    void openSheet();
  }
}
async function takeBack(): Promise<void> {
  if (!row.value || busy.value) return;
  busy.value = true;
  const ok = await sign("canvas.takeBack", { id: props.id }, t("canvas.takeBack"), row.value.title, "canvas");
  busy.value = false;
  if (ok) about.value = false;
}
async function resume(): Promise<void> {
  if (!row.value || busy.value) return;
  busy.value = true;
  const ok = await sign("canvas.resume", { id: props.id }, t("canvas.resume"), row.value.title, "canvas");
  busy.value = false;
  if (ok) {
    toast(t(`canvas.stand.starting.${agent.value}`));
    leave();
  }
}
async function browse(): Promise<void> {
  const url = link.value;
  link.value = null;
  if (url) await openLink(url).catch(() => toast(t("canvas.noBrowser"), "bad"));
}

const stands = computed(() => {
  const stand = row.value?.stand;
  if (stand === "unheard") return t("canvas.stand.unheard");
  if (stand === "past") return t("canvas.pastHint");
  return stand && held.value ? t(`canvas.stand.${stand}.${agent.value}`) : "";
});
const troubled = computed(() => ["ended", "typed", "away", "unheard"].includes(row.value?.stand ?? ""));
</script>

<template>
  <Back :title="row?.title ?? ''" :sub="row ? `${t(`canvas.agent.${row.agent}`)} · ${row.projectName}` : ''">
    <button v-if="!about" type="button" data-h="btn" data-quiet data-cut="4" style="width:40px;height:40px" :aria-label="t('canvas.reload')" @click="load()"><Icon name="restart" :size="17" /></button>
  </Back>

  <!-- The page in front, what it asks under it -->
  <template v-if="!about">
    <div ref="region" class="cvpage" :class="{ typing }">
      <div v-if="state !== 'drawn'" class="cvwait">
        <p class="p s">{{ state === "loading" ? t("common.loading") : t(`canvas.page.${state}`) }}</p>
        <button v-if="state === 'died' || state === 'failed'" type="button" data-h="btn" data-cut="5" style="height:38px;padding:0 16px" @click="load()">{{ t("canvas.reload") }}</button>
      </div>
    </div>
    <div v-if="link" class="cvbar" data-h="card" data-cut="6">
      <span class="tx"><b class="strong-t">{{ t("canvas.link") }}</b><span class="hint cut">{{ link }}</span></span>
      <button type="button" data-h="btn" data-quiet data-cut="4" style="width:38px;height:38px" :aria-label="t('canvas.linkLeave')" @click="link = null"><Icon name="close" :size="15" /></button>
      <button type="button" data-h="btn" data-primary data-cut="5" style="height:40px;padding:0 14px" @click="browse"><Icon name="external" :size="15" />{{ t("canvas.browser") }}</button>
    </div>
    <div v-else-if="!sheet" class="cvbar" data-h="card" data-cut="6">
      <span class="tx"><b class="strong-t">{{ t(questions.length || !open ? "canvas.decisions" : "canvas.note") }}</b><span class="hint cut">{{ line }}</span></span>
      <button v-if="deciding" type="button" class="big" data-h="btn" data-primary :data-tone="agent" data-cut="6" @click="openSheet">{{ t(questions.length ? "canvas.decide" : "canvas.write") }}</button>
      <button v-else-if="open ? questions.length : told || held" type="button" class="big" data-h="btn" data-cut="6" @click="about = true">{{ t(open ? "canvas.readQuestions" : "canvas.look") }}</button>
    </div>
    <div v-else ref="sheetBox" class="cvsheet" :class="{ typing, dragging }" :style="sunk ? { transform: `translateY(${sunk}px)` } : undefined" data-h="card" data-cut="10" @focusin="onField" @focusout="offField">
      <button type="button" class="cvgrab" :aria-label="t('canvas.fold')" @click="drag.wasDrag() || closeSheet()" @pointerdown="drag.down" @pointermove="drag.move" @pointerup="drag.up" @pointercancel="drag.up"><i></i></button>
      <div class="cvscroll">
        <section v-for="(q, n) in questions" :key="q.id" class="cvq">
          <div class="cvhead"><b :id="`q-${q.id}`" class="strong-t">{{ n + 1 }} · {{ q.title ?? q.question }}</b><span v-if="n === 0" class="hint">{{ done }} / {{ questions.length }}</span></div>
          <p v-if="q.title" class="p">{{ q.question }}</p>
          <div v-if="q.type === 'single' || q.type === 'multi'" data-h="list" :role="q.type === 'single' ? 'radiogroup' : 'group'" :aria-labelledby="`q-${q.id}`" style="margin:0 -6px">
            <div v-for="option in q.options" :key="option.id" class="opt" data-h="row" :role="q.type === 'single' ? 'radio' : 'checkbox'" :aria-checked="picked(q, option, draft)" :data-sel="picked(q, option, draft) ? 1 : undefined" @click="pick(q, option)">
              <span data-h="check" :aria-checked="picked(q, option, draft)"></span>
              <span class="optx"><span>{{ option.label }}</span><span v-if="recommends(q, option)" class="optd" :class="`${agent}-t`">{{ t("canvas.recommended") }}</span></span>
            </div>
          </div>
          <span v-else-if="q.type === 'yesno'" data-h="seg" class="seg-wide" data-cut="5" role="group" :aria-labelledby="`q-${q.id}`"><button v-for="value in [true, false]" :key="String(value)" type="button" :class="{ on: draft.picks[q.id] === value }" :aria-pressed="draft.picks[q.id] === value" @click="yesNo(q, value)">{{ t(value ? "canvas.yes" : "canvas.no") }}</button></span>
          <label v-else-if="q.type === 'number'" data-h="field" class="fld" data-cut="5"><input type="text" inputmode="decimal" autocomplete="off" :value="typeof draft.picks[q.id] === 'number' ? figure(draft.picks[q.id] as number) : ''" :aria-labelledby="`q-${q.id}`" @change="setNumber(q, $event)" /><span v-if="q.unit" class="hint">{{ q.unit }}</span></label>
          <label v-else data-h="field" class="fld area" data-cut="5"><textarea maxlength="4000" :value="typeof draft.picks[q.id] === 'string' ? (draft.picks[q.id] as string) : ''" :placeholder="recommendedWords(q) || t('canvas.textPlaceholder')" :aria-labelledby="`q-${q.id}`" @input="setPick(q, ($event.target as HTMLTextAreaElement).value || undefined)"></textarea></label>
          <span v-if="(q.type === 'yesno' || q.type === 'number') && q.recommended !== undefined" class="hint" :class="`${agent}-t`">{{ t("canvas.recommendedIs", { value: recommendedWords(q) }) }}</span>
          <label v-if="draft.noting[q.id]" data-h="field" class="fld area" data-cut="5"><textarea v-model="draft.notes[q.id]" maxlength="4000" :placeholder="t('canvas.notePlaceholder')" :aria-label="t('canvas.notePlaceholder')"></textarea></label>
          <button v-else type="button" class="cvnote" @click="draft.noting[q.id] = true"><Icon name="plus" :size="13" />{{ t("canvas.addNote") }}</button>
        </section>
        <label data-h="field" class="fld area" data-cut="5"><textarea v-model="draft.free" maxlength="8000" :placeholder="t('canvas.freePlaceholder')" :aria-label="t('canvas.freePlaceholder')"></textarea></label>
        <div class="enc"><Lock /><span>{{ t("canvas.sealed") }}</span></div>
      </div>
      <p v-if="row?.stand === 'failed'" class="hint bad-t" role="alert" style="margin:0">{{ t("canvas.stand.failed") }}</p>
      <div class="row2 cvsend">
        <button v-if="suggests" type="button" class="big" data-h="btn" data-cut="6" @click="pickRecommended(questions, draft)">{{ t("canvas.pickRecommended") }}</button>
        <button type="button" class="big" data-h="btn" data-primary :data-tone="agent" data-cut="6" :disabled="busy" @click="send"><Icon name="send" :size="16" />{{ t(`canvas.send.${agent}`) }}</button>
      </div>
    </div>
  </template>

  <!-- Where the answer stands, or what is asked -->
  <div v-else-if="row" class="body scroll">
    <section v-if="!open" data-h="card" :data-tone="troubled ? 'warn' : undefined" data-cut="6" class="pad" style="display:flex;gap:10px">
      <span :class="troubled ? 'warn-t' : 'faint-t'" style="margin-top:2px;display:flex"><Icon name="info" :size="17" /></span>
      <div><div class="strong-t" style="font-weight:600">{{ held ? t("canvas.held") : t(row.answered ? "canvas.answered" : "canvas.notAnswered") }}</div><p v-if="stands" class="p s" style="margin-top:3px">{{ stands }}</p></div>
    </section>
    <section v-else-if="!canAnswer" data-h="card" data-cut="6" class="pad" style="display:flex;gap:10px"><span class="faint-t" style="margin-top:2px;display:flex"><Icon name="eye" :size="17" /></span><p class="p s" style="color:var(--ink)">{{ t("canvas.watchOnly") }}</p></section>
    <template v-if="questions.length && (open || told)">
      <div class="lbl"><span>{{ t(open ? "canvas.asked" : "canvas.yours") }}</span><b>{{ questions.length }}</b></div>
      <section data-h="card" data-cut="6" style="padding:4px 6px">
        <div v-for="(q, n) in questions" :key="q.id" class="cvsaid">
          <span class="faint-t no">{{ n + 1 }}</span>
          <span class="tx"><span v-if="q.title || !open" class="hint">{{ q.title ?? q.question }}</span><span class="strong-t" :class="{ 'faint-t': !open && said(q) === null }">{{ open ? q.question : (said(q) ?? t("canvas.undecided")) }}</span><span v-if="open && q.options" class="hint">{{ q.options.map((each) => each.label).join(" · ") }}</span><span v-if="!open && draft.notes[q.id]?.trim()" class="hint">{{ draft.notes[q.id].trim() }}</span></span>
        </div>
        <div v-if="!open && draft.free.trim()" class="cvsaid"><span class="faint-t no">+</span><span class="tx">{{ draft.free.trim() }}</span></div>
      </section>
    </template>
    <div class="sp"></div>
    <div class="col" style="margin-bottom:14px">
      <button v-if="row.stand === 'ended' && canAnswer" type="button" class="big wide" data-h="btn" data-primary :data-tone="agent" data-cut="6" :disabled="!canManage || busy" @click="resume"><Icon name="restart" :size="16" />{{ t("canvas.resume") }}</button>
      <p v-if="row.stand === 'ended' && canAnswer && !canManage" class="hint" style="margin:0">{{ t("canvas.resumeNeeds") }}</p>
      <div class="row2">
        <button v-if="held && row.stand !== 'typed' && canAnswer" type="button" class="big" data-h="btn" data-cut="6" :disabled="busy" @click="takeBack">{{ t("canvas.takeBack") }}</button>
        <button type="button" class="big" data-h="btn" data-cut="6" @click="about = false"><Icon name="layout" :size="16" />{{ t("canvas.openPage") }}</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cvpage { position: relative; flex: 1; min-height: 0; overflow: hidden; }
.cvwait { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 24px; text-align: center; }
.cvbar { flex: none; margin: 10px; padding: 9px 9px 9px 16px; display: flex; align-items: center; gap: 10px; }
.cvbar .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.cut { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cvsheet { flex: 0 1 auto; max-height: 58%; min-height: 0; box-sizing: border-box; margin: 8px 8px 10px; padding: 0 16px 14px; display: flex; flex-direction: column; gap: 10px; }
/* A field is written in: the sheet takes the page's room too, and any field can come over the keyboard. */
.cvpage.typing { flex: 0 0 0; }
.cvsheet { transition: transform 0.2s cubic-bezier(0.2, 0.8, 0.2, 1); }
.cvsheet.dragging { transition: none; }
.cvsheet.typing { flex: 1 1 0; max-height: none; }
.cvsheet.typing .cvscroll { flex: 1 1 0; padding-bottom: 50vh; }
.cvgrab { touch-action: none; flex: none; height: 24px; display: flex; align-items: center; justify-content: center; }
.cvgrab i { width: 38px; height: 4px; border-radius: 2px; background: rgba(255, 255, 255, 0.18); }
.cvscroll { flex: 0 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; display: flex; flex-direction: column; gap: 18px; padding: 0 6px; margin: 0 -6px; }
.cvscroll > * { flex: none; }
.cvq { display: flex; flex-direction: column; gap: 9px; }
.cvq .p { color: var(--muted); }
.cvhead { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; font-size: calc(var(--fs) * 15px); overflow-wrap: anywhere; }
.cvhead .hint { flex: none; }
.cvnote { align-self: flex-start; display: flex; align-items: center; gap: 6px; padding: 6px 0; font-size: calc(var(--fs) * 13px); color: var(--muted); }
.cvsend { flex: none; }
.cvsend .big { min-width: 0; padding: 0 10px !important; }
.cvsaid { display: flex; gap: 10px; padding: 11px 10px; font-size: calc(var(--fs) * 14px); line-height: 1.4; }
.cvsaid + .cvsaid { border-top: 1px solid var(--line, rgba(255, 255, 255, 0.08)); }
.cvsaid .no { flex: none; width: 16px; }
.cvsaid .tx { min-width: 0; display: flex; flex-direction: column; gap: 3px; white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
