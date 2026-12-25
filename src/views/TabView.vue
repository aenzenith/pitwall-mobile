<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { Terminal } from "@xterm/xterm";
import Icon from "@pw/components/Icon.vue";
import AgentMark from "@pw/components/AgentMark.vue";
import Back from "../parts/Back.vue";
import Sheet from "../parts/Sheet.vue";
import TabStrip from "../parts/TabStrip.vue";
import Pictures from "../parts/Pictures.vue";
import ChatView from "./ChatView.vue";
import { t } from "../lib/i18n";
import { ask, back, canWrite, current, go, leaver, onEv, sign, tell, toast, view } from "../lib/store";
import { agentName, agentOf, asks, atWork, bufferText, cellOf, FONT_SIZE, isChat, KEYS, keyData, kindName, MIN_FONT, onSide, useGrant, withCtrl } from "../lib/term";
import { makeTerm } from "../lib/xterm";
import { useDraft } from "../lib/draft";
import { PICTURES_MAX, usePictures } from "../lib/pictures";
import type { TabRow } from "../lib/types";

const props = defineProps<{ id?: number }>();
const id = Number(props.id ?? current.value?.params?.id);
const tab = computed<TabRow | null>(() => view.value?.tabs.find((each) => each.id === id) ?? null);
const leave = leaver();
const chat = computed(() => isChat(tab.value?.kind));
const tone = computed(() => (tab.value && agentOf(tab.value.kind)) || undefined);
const handle = computed(() => {
  const found = view.value?.projects.flatMap((project) => project.sessions).find((session) => session.tab === id);
  return found?.handle ?? null;
});
const waitHandle = computed(() => view.value?.waits.find((wait) => wait.tab === id)?.handle ?? null);

/* ---------- the tab arrives, or it never does ---------- */

const lost = window.setTimeout(() => {
  if (!tab.value) {
    toast(t("term.gone"), "warn");
    back();
  }
}, 7000);
watch(tab, (now, was) => {
  if (was && !now && !closing) {
    toast(t("term.gone"), "warn");
    back();
  }
});

/* ---------- the screen ---------- */

const box = ref<HTMLElement | null>(null);
const host = ref<HTMLElement | null>(null);
let term: Terminal | null = null;
const mac = ref({ cols: 0, rows: 0 });
const ended = ref(false);
const failed = ref(false);
const wide = ref(false);
const fitted = ref(false);
const land = ref(onSide());

let last = -1;
let ready = false;
let queue: { seq: number; data: string }[] = [];
let flushing = 0;

// Keeps the cursor's line in view: a tab the Mac drew taller than the phone is read where it is typed.
function toBottom(): void {
  const el = box.value;
  if (!el || !term) return;
  const y = (term.buffer.active.cursorY + 1) * cellOf(term).h + 8;
  el.scrollTop = Math.max(0, y - el.clientHeight + 28);
}

function measure(): void {
  if (!term || !box.value) return;
  const cell = cellOf(term);
  const avail = box.value.clientWidth - 20;
  if (land.value && mac.value.cols) {
    const needed = mac.value.cols * cell.w;
    const size = Math.max(MIN_FONT, Math.min(FONT_SIZE, Math.floor((Number(term.options.fontSize) * avail) / needed)));
    if (size !== term.options.fontSize) term.options.fontSize = size;
  } else if (term.options.fontSize !== FONT_SIZE) term.options.fontSize = FONT_SIZE;
  void nextTick(() => {
    if (term && box.value) wide.value = mac.value.cols * cellOf(term).w > box.value.clientWidth - 20;
  });
}

function flush(): void {
  flushing = 0;
  if (!term || !ready) return;
  queue.sort((a, b) => a.seq - b.seq);
  const near = !box.value || box.value.scrollHeight - box.value.scrollTop - box.value.clientHeight < 40;
  for (const part of queue) {
    if (part.seq <= last) continue;
    last = part.seq;
    term.write(part.data);
  }
  queue = [];
  if (near) void nextTick(toBottom);
}

function later(): void {
  if (!flushing) flushing = window.setTimeout(flush, 0);
}

function size(cols: number, rows: number): void {
  if (!term || !cols || !rows) return;
  mac.value = { cols, rows };
  if (term.cols !== cols || term.rows !== rows) term.resize(cols, rows);
  measure();
}

async function start(): Promise<void> {
  ready = false;
  failed.value = false;
  const reply = await ask<{ data: string; seq: number; cols: number; rows: number }>("tab.watch", { tab: id });
  if (!reply || !term) {
    failed.value = true;
    return;
  }
  term.reset();
  size(reply.cols, reply.rows);
  await new Promise<void>((done) => term!.write(reply.data ?? "", done));
  last = reply.seq;
  ready = true;
  flush();
  void nextTick(toBottom);
  void pictures.resume();
}

function setup(): void {
  if (term || !host.value) return;
  term = makeTerm(host.value, mac.value.cols || 80, mac.value.rows || 24);
  // The helper textarea of xterm never raises the keyboard: typing is the write row's.
  term.textarea?.setAttribute("inputmode", "none");
  term.textarea?.setAttribute("readonly", "readonly");
  void start();
}

watch([chat, tab, host], () => {
  if (tab.value && !chat.value) void nextTick(setup);
}, { flush: "post", immediate: true });

const offs = [
  onEv("tab", (data: { tab: number; seq: number; data: string }) => {
    if (data.tab !== id) return;
    queue.push({ seq: data.seq, data: data.data });
    if (ready) later();
  }),
  onEv("tab-reset", (data: { tab: number }) => {
    if (data.tab !== id || chat.value) return;
    queue = [];
    void tell("tab.unwatch", { tab: id }).then(start);
  }),
  onEv("tab-size", (data: { tab: number; cols: number; rows: number }) => {
    if (data.tab === id) size(data.cols, data.rows);
  }),
  onEv("tab-exit", (data: { tab: number }) => {
    if (data.tab !== id) return;
    ended.value = true;
    void grant.end();
  }),
];

function onResize(): void {
  land.value = onSide();
  measure();
  if (fitted.value) fitSoon();
}
window.addEventListener("resize", onResize);

onMounted(() => measure());
onBeforeUnmount(() => {
  window.clearTimeout(lost);
  window.clearTimeout(fitTimer);
  window.removeEventListener("resize", onResize);
  offs.forEach((off) => off());
  window.clearTimeout(flushing);
  if (!chat.value) void tell("tab.unwatch", { tab: id });
  term?.dispose();
  term = null;
});

/* ---------- the grant and the keys ---------- */

const grant = useGrant(() => ({ id, name: tab.value?.name ?? "", projectName: tab.value?.projectName ?? "" }));
const mode = ref<"line" | "key">("line");
const line = useDraft(`line:${tab.value?.project ?? ""}:${id}`);
const ctrl = ref(false);
const alt = ref(false);
const inputEl = ref<HTMLInputElement | null>(null);
const dialog = computed(() => asks(tab.value));
const writing = computed(() => grant.on.value && !ended.value && !dialog.value);

// Pictures for the agent: once picked they go into its box by themselves, never sent; one the Mac
// didn't take waits over the keys with a button of its own. A chat tab's are its own view's
// (this one is never `ready` there).
const pictures = usePictures(id, { tab: () => tab.value, grant, ready: () => ready && !ended.value, landed: () => void putPictures() });
const shots = computed(() => pictures.tray.images);
const putting = ref(false);
async function putPictures(): Promise<void> {
  const images = [...shots.value];
  if (!images.length || putting.value || !writing.value) return;
  putting.value = true;
  const done = await ask("tab.image", { tab: id, images: images.map((each) => each.data) }, "keys");
  putting.value = false;
  if (!done) return;
  pictures.tray.images = shots.value.filter((each) => !images.includes(each));
  grant.touch();
}

async function openWrite(): Promise<void> {
  if (await grant.open()) void nextTick(() => mode.value === "key" && inputEl.value?.focus());
}

/** Whether the Mac took them. */
async function sendRaw(data: string): Promise<boolean> {
  if (!data) return true;
  grant.touch();
  return (await ask("tab.input", { tab: id, data }, "keys")) !== null;
}

function send(data: string): void {
  let out = data;
  if (ctrl.value) out = withCtrl(out);
  if (alt.value) out = KEYS.esc + out;
  ctrl.value = alt.value = false;
  void sendRaw(out);
}

async function sendLine(): Promise<void> {
  const text = line.value;
  line.value = "";
  // One the Mac didn't take comes back to be sent again, unless another is being typed or the
  // grant went with it (what was half typed is dropped then).
  if (!(await sendRaw(text + KEYS.enter)) && grant.on.value && !line.value) line.value = text;
}

function onKeydown(event: KeyboardEvent): void {
  if (event.isComposing || event.key === "Unidentified") return;
  if (mode.value === "line") {
    if (event.key === "Enter") {
      event.preventDefault();
      void sendLine();
    } else if (event.ctrlKey && event.key.length === 1) {
      event.preventDefault();
      void sendRaw(withCtrl(event.key));
    }
    return;
  }
  const data = keyData(event);
  if (data !== null) {
    event.preventDefault();
    send(data);
  }
}
function onBefore(event: InputEvent): void {
  if (mode.value !== "key") return;
  if (event.inputType === "deleteContentBackward") {
    event.preventDefault();
    send(KEYS.backspace);
  } else if (event.inputType === "insertLineBreak") {
    event.preventDefault();
    send(KEYS.enter);
  }
}
function onInput(event: Event): void {
  const el = event.target as HTMLInputElement;
  if (mode.value !== "key" || (event as InputEvent).isComposing) return;
  const text = (event as InputEvent).data ?? "";
  el.value = "";
  line.value = "";
  if (text) send(text);
}
function onCompositionEnd(event: CompositionEvent): void {
  if (mode.value !== "key") return;
  (event.target as HTMLInputElement).value = "";
  line.value = "";
  if (event.data) send(event.data);
}

async function paste(): Promise<void> {
  let text = "";
  try {
    text = await navigator.clipboard.readText();
  } catch {
    toast(t("term.noClipboard"), "warn");
    return;
  }
  if (!text) return;
  grant.touch();
  await ask("tab.paste", { tab: id, text }, "keys");
}

function pickMode(next: "line" | "key"): void {
  mode.value = next;
  if (next === "key") void nextTick(() => inputEl.value?.focus());
}
function focusKeys(): void {
  if (writing.value && mode.value === "key") inputEl.value?.focus();
}
function keyboard(): void {
  mode.value = "key";
  void nextTick(() => inputEl.value?.focus());
}

/* ---------- fitting the Mac's tab to the phone ---------- */

let fitTimer = 0;
async function fitNow(): Promise<void> {
  if (!term || !box.value) return;
  const cell = cellOf(term);
  const cols = Math.max(20, Math.floor((box.value.clientWidth - 20) / cell.w));
  const rows = Math.max(6, Math.floor((box.value.clientHeight - 16) / cell.h));
  await ask("tab.fit", { tab: id, cols, rows });
}
function fitSoon(): void {
  window.clearTimeout(fitTimer);
  fitTimer = window.setTimeout(() => void fitNow(), 400);
}
async function setFit(on: boolean): Promise<void> {
  if (on) {
    if (!(await grant.open())) return;
    fitted.value = true;
    await fitNow();
  } else {
    window.clearTimeout(fitTimer);
    fitted.value = false;
    // A Mac before this word keeps the phone's size until the tab is left, as it did.
    await tell("tab.fit", { tab: id, off: true });
  }
}
watch(grant.on, (now) => {
  if (!now) {
    window.clearTimeout(fitTimer);
    fitted.value = false;
    // Whatever was half typed is dropped with the grant.
    line.value = "";
    ctrl.value = alt.value = false;
  }
});

/* ---------- the menu ---------- */

type Menu = null | "menu" | "rename" | "last" | "close";
const menu = ref<Menu>(null);
const name = ref("");
const lastText = ref<string | null>(null);
const lastBusy = ref(false);
let closing = false;

function openMenu(): void {
  menu.value = "menu";
}
function shut(): void {
  menu.value = null;
}
function toRename(): void {
  name.value = tab.value?.name ?? "";
  menu.value = "rename";
}
async function rename(): Promise<void> {
  const next = name.value.trim();
  if (!next || !tab.value) return;
  const done = await sign("tab.rename", { tab: id, name: next }, t("term.bio.rename"), `${tab.value.projectName} · ${tab.value.name}`);
  if (done) shut();
}
async function pin(): Promise<void> {
  if (!tab.value) return;
  const pinned = !tab.value.pinned;
  const done = await sign("tab.pin", { tab: id, pinned }, t(pinned ? "term.bio.pin" : "term.bio.unpin"), `${tab.value.projectName} · ${tab.value.name}`);
  if (done) shut();
}
async function readLast(): Promise<void> {
  if (!handle.value) return;
  menu.value = "last";
  lastText.value = null;
  lastBusy.value = true;
  const reply = await ask<{ text: string | null }>("session.last", { handle: handle.value });
  lastBusy.value = false;
  lastText.value = reply?.text ?? "";
}
async function copyScreen(): Promise<void> {
  if (!term) return;
  const text = bufferText(term);
  try {
    await navigator.clipboard.writeText(text);
    toast(t("term.copied"), "run");
  } catch {
    toast(t("term.noClipboard"), "warn");
  }
  shut();
}
function askClose(): void {
  if (!tab.value || tab.value.pinned) return;
  if (atWork(tab.value)) menu.value = "close";
  else void doClose(false);
}
async function doClose(force: boolean): Promise<void> {
  if (!tab.value) return;
  const args: Record<string, unknown> = { tab: id };
  if (force) args.force = true;
  closing = true;
  const done = await sign("tab.close", args, t("term.bio.close"), `${tab.value.projectName} · ${tab.value.name}`);
  if (!done) {
    closing = false;
    return;
  }
  shut();
  leave();
}

const sub = computed(() => {
  const row = tab.value;
  if (!row) return "";
  const parts = [row.projectName, row.kind === "shell" ? t("term.kind.shell") : agentName(row.kind), row.kind === "shell" ? "" : kindName(row.kind)].filter(Boolean);
  if ((row.byPhone || fitted.value) && mac.value.cols && !chat.value) parts.push(`${mac.value.cols} × ${mac.value.rows}`, t("term.size.phone"));
  return parts.join(" · ");
});
const prompt = computed(() => (tab.value?.kind === "shell" ? "$" : ">"));
</script>

<template>
  <!-- A chat tab: its own body -->
  <template v-if="chat && tab">
    <Back :title="tab.name" :sub="sub">
      <button type="button" data-h="btn" data-quiet data-cut="4" style="width:40px;height:40px" :aria-label="t('term.menu.aria')" @click="openMenu"><Icon name="more" :size="20" /></button>
    </Back>
    <TabStrip :tab="tab" />
    <ChatView :tab="tab" />
  </template>

  <template v-else-if="tab">
    <!-- header: portrait is Back; landscape is one line -->
    <div v-if="land" style="display:flex;align-items:center;gap:10px;padding:0 12px 6px 6px;height:42px;flex:none">
      <button type="button" data-h="btn" data-quiet data-cut="4" style="width:36px;height:36px" :aria-label="t('common.back')" @click="back()"><Icon name="back" :size="18" /></button>
      <span class="strong-t" style="font-weight:600;font-size:calc(var(--fs)*15px);white-space:nowrap">{{ tab.name }}</span>
      <span class="hint" style="font-size:calc(var(--fs)*12.5px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0">{{ tab.projectName }} · {{ agentName(tab.kind) }}<template v-if="mac.cols"> · {{ t("term.size.mac", { c: mac.cols, r: mac.rows }) }}</template></span>
      <span class="sp"></span>
      <div v-if="writing" class="lease" data-h="card" data-tone="run" data-cut="5" style="height:34px"><span data-h="dot" data-tone="run" data-pulse></span><span style="color:var(--ink)">{{ t("term.lease") }}</span><span class="mono">{{ grant.left.value }}</span><button type="button" data-h="btn" data-quiet data-cut="4" style="height:26px" @click="grant.end()">{{ t("term.end") }}</button></div>
      <button v-else-if="canWrite && !ended && !dialog" type="button" data-h="btn" data-primary :data-tone="tone" data-cut="5" style="height:34px;padding:0 12px" :disabled="grant.busy.value" @click="openWrite"><Icon name="shield" :size="15" />{{ t("term.open") }}</button>
      <button type="button" data-h="btn" data-quiet data-cut="4" style="width:36px;height:36px" :aria-label="t('term.menu.aria')" @click="openMenu"><Icon name="more" :size="18" /></button>
    </div>
    <Back v-else :title="tab.name" :sub="sub">
      <button type="button" data-h="btn" data-quiet data-cut="4" style="width:40px;height:40px" :aria-label="t('term.menu.aria')" @click="openMenu"><Icon name="more" :size="20" /></button>
    </Back>
    <TabStrip v-if="!land" :tab="tab" />

    <div class="body" :style="land ? 'padding:0 12px 10px;gap:6px' : 'padding:0 10px 6px;gap:6px'">
      <div v-if="writing && !land" class="lease" data-h="card" data-tone="run" data-cut="5"><span data-h="dot" data-tone="run" data-pulse></span><span style="flex:1;color:var(--ink)">{{ t("term.lease") }}</span><span class="mono">{{ grant.left.value }}</span><button type="button" data-h="btn" data-quiet data-cut="4" style="height:30px" @click="grant.end()">{{ t("term.end") }}</button></div>

      <div ref="box" class="scr term" data-h="screen" style="flex:1;min-height:0;overflow:auto" @click="focusKeys"><div ref="host"></div></div>

      <div v-if="failed" class="row2" style="align-items:center"><span class="hint" style="flex:1">{{ t("term.failed") }}</span><button type="button" data-h="btn" data-cut="5" style="height:36px;flex:none" @click="start">{{ t("term.retry") }}</button></div>

      <!-- Mac's size, when the screen shows it by panning -->
      <div v-if="!land && !writing && !failed && !ended && mac.cols && !(tab.byPhone || fitted)" style="display:flex;gap:8px;align-items:center;padding:0 2px">
        <span class="chip" data-h="card" data-cut="4" style="height:24px"><Icon name="window" :size="13" />{{ t("term.size.mac", { c: mac.cols, r: mac.rows }) }}</span>
        <span v-if="wide" class="hint">{{ t("term.size.pan") }}</span>
      </div>

      <!-- the shell ended -->
      <p v-if="ended" class="hint" style="padding:2px 6px 8px">{{ t("term.ended") }}</p>

      <!-- a dialog is on the screen: no raw keys, the card answers it -->
      <section v-else-if="dialog" data-h="card" :data-tone="tone" data-cut="6" class="pad col" style="gap:8px;flex:none">
        <div style="display:flex;align-items:center;gap:9px">
          <AgentMark v-if="tone" :agent="tone" :size="15" />
          <span class="strong-t" style="font-weight:600;flex:1">{{ tab.state === "permission" ? t("term.dialog.permission") : t("term.dialog.asking") }}<template v-if="tab.state === 'permission' && tab.tool"> · <span lang="en">{{ tab.tool }}</span></template></span>
          <span v-if="grant.on.value" class="lease mono" style="height:auto;padding:0;font-size:calc(var(--fs)*12px);color:var(--faint)">{{ t("term.lease.short", { left: grant.left.value }) }}</span>
        </div>
        <p class="p s" style="color:var(--ink)">{{ t(waitHandle ? "term.dialog.p" : "wait.onMac") }}</p>
        <button v-if="waitHandle" type="button" class="big wide" data-h="btn" data-primary :data-tone="tone" data-cut="6" @click="go('wait', { handle: waitHandle })">{{ t("term.dialog.open") }}</button>
      </section>

      <!-- writing -->
      <template v-else-if="writing">
        <Pictures v-if="shots.length" :images="shots" @drop="pictures.drop"><button type="button" data-h="btn" data-cut="5" style="height:40px;flex:none" :disabled="putting" @click="putPictures">{{ t("pic.put") }}</button></Pictures>
        <div v-if="!land || mode === 'line'" style="display:flex;gap:6px;flex:none">
          <label data-h="field" class="fld" data-cut="5" style="flex:1;height:42px!important">
            <span class="mono" :style="`color:${tab.kind === 'shell' ? 'var(--run-text)' : 'var(--faint)'}`">{{ prompt }}</span>
            <input ref="inputEl" v-model="line" class="mono" style="font-size:calc(var(--fs)*13px)!important" type="text" inputmode="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" :placeholder="mode === 'key' ? t('term.keys.ph') : ''" @keydown="onKeydown" @beforeinput="onBefore" @input="onInput" @compositionend="onCompositionEnd" />
          </label>
          <button type="button" data-h="btn" data-primary data-cut="5" style="width:46px;height:42px;padding:0;justify-content:center" :aria-label="t('common.send')" @click="mode === 'line' ? sendLine() : send(KEYS.enter)">↵</button>
        </div>
        <input v-else ref="inputEl" type="text" inputmode="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-label="" style="position:absolute;left:-9999px;width:1px;height:1px;opacity:0" @keydown="onKeydown" @beforeinput="onBefore" @input="onInput" @compositionend="onCompositionEnd" />

        <div class="xk" style="flex:none">
          <span v-if="land" data-h="seg" data-cut="3"><button type="button" :class="{ on: mode === 'line' }" :aria-pressed="mode === 'line'" @click="pickMode('line')">{{ t("term.mode.line") }}</button><button type="button" :class="{ on: mode === 'key' }" :aria-pressed="mode === 'key'" @click="pickMode('key')">{{ t("term.mode.key") }}</button></span>
          <button type="button" data-h="btn" data-cut="3" @click="send(KEYS.esc)">Esc</button>
          <button type="button" data-h="btn" data-cut="3" @click="send(KEYS.tab)">Tab</button>
          <button type="button" data-h="btn" data-cut="3" :data-primary="ctrl ? '' : null" :aria-pressed="ctrl" @click="ctrl = !ctrl">Ctrl</button>
          <button type="button" data-h="btn" data-cut="3" :data-primary="alt ? '' : null" :aria-pressed="alt" @click="alt = !alt">Alt</button>
          <button type="button" data-h="btn" data-cut="3" @click="sendRaw(KEYS.ctrlC)">^C</button>
          <button type="button" data-h="btn" data-cut="3" @click="send(KEYS.left)">←</button>
          <button type="button" data-h="btn" data-cut="3" @click="send(KEYS.up)">↑</button>
          <button type="button" data-h="btn" data-cut="3" @click="send(KEYS.down)">↓</button>
          <button type="button" data-h="btn" data-cut="3" @click="send(KEYS.right)">→</button>
          <button v-if="land" type="button" data-h="btn" data-cut="3" style="flex:1.6;font-family:inherit!important" @click="keyboard">{{ t("term.keyboard") }}</button>
        </div>
        <div v-if="!land" class="xk" style="flex:none">
          <span data-h="seg" data-cut="3"><button type="button" :class="{ on: mode === 'line' }" :aria-pressed="mode === 'line'" @click="pickMode('line')">{{ t("term.mode.line") }}</button><button type="button" :class="{ on: mode === 'key' }" :aria-pressed="mode === 'key'" @click="pickMode('key')">{{ t("term.mode.key") }}</button></span>
          <button type="button" data-h="btn" data-cut="3" @click="send('|')">|</button>
          <button type="button" data-h="btn" data-cut="3" @click="send('/')">/</button>
          <button type="button" data-h="btn" data-cut="3" @click="send('~')">~</button>
          <button type="button" data-h="btn" data-cut="3" @click="send('-')">-</button>
          <button type="button" data-h="btn" data-cut="3" style="flex:2;font-family:inherit!important" @click="paste">{{ t("term.paste") }}</button>
          <button v-if="tone && pictures.can()" type="button" data-h="btn" data-cut="3" :aria-label="t('pic.add')" :disabled="putting || pictures.tray.picking || shots.length >= PICTURES_MAX" @click="pictures.pick()"><Icon name="image" :size="15" /></button>
        </div>
      </template>

      <!-- watching -->
      <div v-else-if="!land" style="display:flex;gap:8px;align-items:center;flex:none">
        <button v-if="canWrite" type="button" class="big" data-h="btn" data-primary :data-tone="tone" data-cut="6" style="flex:1" :disabled="grant.busy.value" @click="openWrite"><Icon name="shield" :size="16" />{{ t("term.open") }}</button>
        <span v-else style="display:flex;align-items:center;gap:7px;color:var(--muted);font-size:calc(var(--fs)*13px);padding:0 6px;flex:1"><Icon name="eye" :size="16" />{{ t("term.watching") }}</span>
      </div>
    </div>
  </template>

  <div v-else class="center">
    <span class="faint-t"><Icon name="terminal" :size="40" /></span>
    <p class="p">{{ t("term.opening") }}</p>
  </div>

  <!-- the tab's menu: one sheet, its content moves -->
  <Sheet v-if="menu && tab" @close="shut">
    <template v-if="menu === 'menu'">
      <p class="h2">{{ tab.name }}</p>
      <div data-h="list" style="margin:0 -4px">
        <button type="button" class="r" data-h="row" style="min-height:50px" @click="toRename"><span class="mk faint-t"><Icon name="pencil" :size="16" /></span><span class="tx"><span class="nm" style="font-size:calc(var(--fs)*14px);font-weight:500">{{ t("term.menu.rename") }}</span></span></button>
        <button v-if="canWrite" type="button" class="r" data-h="row" style="min-height:50px" @click="pin"><span class="mk faint-t"><Icon name="pin" :size="16" /></span><span class="tx"><span class="nm" style="font-size:calc(var(--fs)*14px);font-weight:500">{{ tab.pinned ? t("term.menu.unpin") : t("term.menu.pin") }}</span></span></button>
        <label v-if="canWrite && !chat" class="r" data-h="row" style="min-height:58px"><span class="tx"><span class="nm" style="font-size:calc(var(--fs)*14px);font-weight:500">{{ t("term.menu.fit") }}</span><span class="ln" style="white-space:normal">{{ t("term.menu.fit.p") }}</span></span><input type="checkbox" role="switch" data-h="switch" :checked="fitted" @change="setFit(($event.target as HTMLInputElement).checked)" /></label>
        <button v-if="!chat" type="button" class="r" data-h="row" style="min-height:50px" @click="copyScreen"><span class="mk faint-t"><Icon name="copy" :size="16" /></span><span class="tx"><span class="nm" style="font-size:calc(var(--fs)*14px);font-weight:500">{{ t("term.menu.copy") }}</span><span class="ln">{{ t("term.menu.copy.p") }}</span></span></button>
        <button v-if="handle" type="button" class="r" data-h="row" style="min-height:50px" @click="readLast"><span class="mk faint-t"><Icon name="window" :size="16" /></span><span class="tx"><span class="nm" style="font-size:calc(var(--fs)*14px);font-weight:500">{{ t("term.menu.last") }}</span><span class="ln">{{ t("term.menu.last.p") }}</span></span></button>
      </div>
      <button v-if="canWrite" type="button" class="big wide" data-h="btn" data-tone="bad" data-cut="6" :disabled="tab.pinned" @click="askClose"><Icon name="close" :size="15" />{{ t("term.menu.close") }}</button>
      <p v-if="canWrite" class="hint" style="margin:-2px 2px 0">{{ t("term.menu.close.p") }}</p>
    </template>

    <template v-else-if="menu === 'rename'">
      <p class="h2">{{ t("term.menu.rename") }}</p>
      <label data-h="field" class="fld" data-cut="5"><input v-model="name" type="text" autocomplete="off" autocorrect="off" spellcheck="false" :aria-label="t('term.menu.rename')" @keydown.enter="rename" /></label>
      <div class="row2"><button type="button" class="big" data-h="btn" data-cut="6" @click="menu = 'menu'">{{ t("common.cancel") }}</button><button type="button" class="big" data-h="btn" data-primary data-cut="6" :disabled="!name.trim()" @click="rename"><Icon name="shield" :size="16" />{{ t("term.rename.go") }}</button></div>
    </template>

    <template v-else-if="menu === 'last'">
      <p class="h2">{{ t("term.menu.last") }}</p>
      <div class="md" data-stretch style="max-height:52vh;overflow-y:auto;user-select:text">
        <p v-if="lastBusy" class="hint">{{ t("term.last.busy") }}</p>
        <p v-else-if="!lastText" class="hint">{{ t("term.last.none") }}</p>
        <template v-else><p v-for="(para, at) in lastText.split(/\n\s*\n/)" :key="at" style="white-space:pre-wrap">{{ para }}</p></template>
      </div>
      <button type="button" class="big wide" data-h="btn" data-cut="6" @click="shut">{{ t("common.close") }}</button>
    </template>

    <template v-else-if="menu === 'close'">
      <p class="h2">{{ t("term.close.title") }}</p>
      <p class="p">{{ t("term.close.p") }}</p>
      <div class="row2"><button type="button" class="big" data-h="btn" data-cut="6" @click="menu = 'menu'">{{ t("common.cancel") }}</button><button type="button" class="big" data-h="btn" data-tone="bad" data-cut="6" @click="doClose(true)"><Icon name="shield" :size="16" />{{ t("term.close.go") }}</button></div>
    </template>
  </Sheet>
</template>
