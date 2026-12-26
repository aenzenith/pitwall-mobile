<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import Icon from "@pw/components/Icon.vue";
import ChatIcon from "@pw/window/chat/ChatIcon.vue";
import ClaudeDot from "@pw/components/ClaudeDot.vue";
import ChatAsk from "../parts/ChatAsk.vue";
import Mic from "../parts/Mic.vue";
import Pictures from "../parts/Pictures.vue";
import VoiceTake from "../parts/VoiceTake.vue";
import { t } from "../lib/i18n";
import { hm } from "../lib/format";
import { useDraft } from "../lib/draft";
import { joined, useVoice } from "../lib/voice";
import { PICTURES_MAX, usePictures, type Picture } from "../lib/pictures";
import { ask, canAnswer, canWrite, lastErr, macTakesAll, onEv, sign, tell, view } from "../lib/store";
import { agentOf, applyFrame, newChat, openCards, paragraphs, pieces, setRunning, takeModels, useGrant, type ChatCard, type ChatEntry, type OpenCard } from "../lib/term";
import type { TabRow } from "../lib/types";

const props = defineProps<{ tab: TabRow }>();

const id = props.tab.id;
const tone = computed(() => agentOf(props.tab.kind) ?? undefined);
const model = newChat();
const tools = new Map<string, ChatEntry & { k: "tool" }>();
const msgs = ref<HTMLElement | null>(null);
const ended = ref(false);
const failed = ref(false);
const cursor = ref<unknown>(null);
const olderBusy = ref(false);

let last = -1;
let ready = false;
let queue: { seq: number; frames: any[] }[] = [];

const near = () => !msgs.value || msgs.value.scrollHeight - msgs.value.scrollTop - msgs.value.clientHeight < 80;
const toBottom = () => void nextTick(() => msgs.value && (msgs.value.scrollTop = msgs.value.scrollHeight));

function flush(): void {
  if (!ready) return;
  const stay = near();
  queue.sort((a, b) => a.seq - b.seq);
  for (const part of queue) {
    if (part.seq <= last) continue;
    last = part.seq;
    for (const frame of part.frames) applyFrame(model, frame, tools, true);
  }
  queue = [];
  if (stay) toBottom();
}

async function open(): Promise<void> {
  failed.value = false;
  const reply = await ask<{ frames: any[]; seq: number; cursor?: unknown; older?: unknown; pending?: OpenCard[]; turnBegan?: number | null; state?: string; info?: unknown }>("chat.open", { tab: id });
  if (!reply) {
    failed.value = true;
    return;
  }
  takeModels(model, reply.info);
  for (const frame of reply.frames ?? []) applyFrame(model, frame, tools);
  model.busy = reply.state === "running" || reply.state === "requires_action";
  // The cards still open are the Mac's word, as the window takes them: one whose frame went past
  // in a dropped queue is shown all the same.
  if (Array.isArray(reply.pending)) {
    model.pending.splice(0, model.pending.length, ...openCards(reply.pending));
  }
  // When the turn under way began, as the Mac knows it (a Mac before this word: unknown, untimed).
  if (model.running && typeof reply.turnBegan === "number" && reply.turnBegan > 0) model.turnBegan = reply.turnBegan;
  cursor.value = reply.cursor ?? null;
  last = reply.seq;
  ready = true;
  flush();
  toBottom();
  void pictures.resume();
}

/** The chat read again whole, from nothing. */
function reopen(): void {
  queue = [];
  ready = false;
  last = -1;
  model.entries.splice(0);
  model.pending.splice(0);
  setRunning(model, false, false);
  model.seen.clear();
  tools.clear();
  void open();
}

async function older(): Promise<void> {
  if (cursor.value === null || cursor.value === undefined || olderBusy.value) return;
  olderBusy.value = true;
  const reply = await ask<{ frames: any[]; cursor: unknown }>("chat.older", { tab: id, cursor: cursor.value });
  olderBusy.value = false;
  if (!reply) return;
  const before = msgs.value?.scrollHeight ?? 0;
  const part = newChat();
  part.models = model.models;
  const own = new Map<string, ChatEntry & { k: "tool" }>();
  for (const frame of reply.frames ?? []) applyFrame(part, frame, own);
  model.entries.unshift(...part.entries);
  cursor.value = reply.cursor ?? null;
  void nextTick(() => msgs.value && (msgs.value.scrollTop += msgs.value.scrollHeight - before));
}

const offs = [
  onEv("chat", (data: { tab: number; seq: number; frames: any[] }) => {
    if (data.tab !== id) return;
    queue.push({ seq: data.seq, frames: data.frames ?? [] });
    flush();
  }),
  // The Mac dropped queued frames of this chat (its queue overflowed): what is shown may lack a
  // pending permission card, so the chat is read again whole.
  onEv("tab-reset", (data: { tab: number }) => {
    if (data.tab === id && !ended.value) reopen();
  }),
  onEv("chat-exit", (data: { tab: number }) => {
    if (data.tab === id) {
      ended.value = true;
      setRunning(model, false, false);
      void grant.end();
    }
  }),
];
onMounted(() => void open());
onBeforeUnmount(() => {
  offs.forEach((off) => off());
  void tell("chat.unwatch", { tab: id });
});

/* ---------- what the chat shows ---------- */

type Block = Exclude<ChatEntry, { k: "tool" }> | { k: "tools"; key: string; items: (ChatEntry & { k: "tool" })[] };
const blocks = computed<Block[]>(() => {
  const out: Block[] = [];
  for (const entry of model.entries) {
    if (entry.k === "tool") {
      const tail = out[out.length - 1];
      if (tail && tail.k === "tools") tail.items.push(entry);
      else out.push({ k: "tools", key: entry.key, items: [entry] });
    } else out.push(entry);
  }
  return out;
});

const ICONS: Record<string, string> = { Read: "file", Edit: "edit", MultiEdit: "edit", NotebookEdit: "edit", Write: "file-plus", Bash: "terminal", Grep: "search", Glob: "search", WebFetch: "globe", WebSearch: "globe", Task: "agent", Agent: "agent" };
const iconOf = (name: string) => (ICONS[name] ?? "tool") as any;

watch(() => model.pending.length, () => toBottom());

/* ---------- the card a request opens ---------- */

// One the turn went on without (`non_blocking`) comes after those it waits for.
const card = computed<ChatCard | null>(() => model.pending.find((each) => !each.request?.non_blocking) ?? model.pending[0] ?? null);
// The phone answers a card with its terminal's write right (`chat.answer`), or, with Yanıtlar alone,
// as the waiting screen does (`wait.answer`, by the session's handle there).
const handle = computed(() => view.value?.waits.find((wait) => wait.tab === id && wait.kind !== "finished")?.handle ?? null);
const mayAnswer = computed(() => canWrite.value || (canAnswer.value && !!handle.value));

// One answer at a time: a second tap meanwhile would sign the same card again.
const answering = ref(false);
async function answer(what: Record<string, unknown>, title: string, detail: string): Promise<void> {
  if (answering.value) return;
  answering.value = true;
  try {
    await sendAnswer(what, title, detail);
  } finally {
    answering.value = false;
  }
}
async function sendAnswer(what: Record<string, unknown>, title: string, detail: string): Promise<void> {
  const open = card.value;
  if (!open) return;
  lastErr.value = null;
  const said = `${props.tab.projectName}${detail ? ` · ${detail}` : ""}`;
  const done = canWrite.value
    ? await sign("chat.answer", { tab: id, request: open.requestId, answer: what }, title, said)
    : handle.value
      ? await sign("wait.answer", { handle: handle.value, tab: id, request: open.requestId, answer: what }, title, said)
      : false;
  if (done) {
    const at = model.pending.findIndex((each) => each.requestId === open.requestId);
    if (at >= 0) model.pending.splice(at, 1);
  } else if (!ended.value && ["stale", "refused", "gone"].includes(lastErr.value ?? "")) {
    // Answered elsewhere, or gone with its turn: the chat as it stands now, without the dead card.
    reopen();
  }
}

/* ---------- what the agent is at, over the composer ---------- */

const tick = ref(Date.now());
let ticker: ReturnType<typeof setInterval> | undefined;
watch(
  () => model.running,
  (on) => {
    clearInterval(ticker);
    ticker = undefined;
    tick.value = Date.now();
    if (on) ticker = setInterval(() => (tick.value = Date.now()), 1000);
  },
  { immediate: true },
);
onBeforeUnmount(() => clearInterval(ticker));

const PHASE_KEYS = { thinking: "term.chat.phase.thinking", writing: "term.chat.phase.writing", working: "term.chat.phase.working" } as const;
// The turn's three words lie under the one shown, so the light sweeps one width as they change.
const phaseWords = computed(() => Object.values(PHASE_KEYS).map((key) => t(key)));
const phase = computed(() => (model.running && (!card.value || card.value.request?.non_blocking) && !ended.value ? t(PHASE_KEYS[model.phase]) : null));
const elapsed = computed(() => {
  if (!model.turnBegan) return "";
  const seconds = Math.max(0, Math.round((tick.value - model.turnBegan) / 1000));
  return seconds < 60 ? t("term.chat.secs", { n: seconds }) : t("term.chat.mins", { m: Math.floor(seconds / 60), s: seconds % 60 });
});
const TASK_TOOLS = new Set(["Task", "Agent"]);
const COMMAND_ROWS = new Set(["Bash", "Shell", "shell", "local_shell", "exec_command"]);
const counts = computed(() => {
  let tasks = 0;
  let commands = 0;
  const files = new Set<string>();
  for (const entry of model.entries) {
    if (entry.k !== "tool") continue;
    if (TASK_TOOLS.has(entry.name)) tasks++;
    else if (COMMAND_ROWS.has(entry.name)) commands++;
    if (!entry.bad) for (const path of entry.paths) files.add(path);
  }
  return { tasks, files: files.size, commands };
});
/** Why the turn stands still: its request failed and is tried again, or waits for the usage limit. */
const retry = computed(() => {
  const now = model.retry;
  if (!now || ended.value) return null;
  if (now.resetsAt) return t("term.chat.retry.limit", { time: hm(now.resetsAt) });
  return now.attempt && now.max ? t("term.chat.retry.count", { attempt: now.attempt, max: now.max }) : t("term.chat.retry.plain");
});
const lineShown = computed(() => !!phase.value || counts.value.tasks + counts.value.files + counts.value.commands > 0);

/* ---------- writing ---------- */

const grant = useGrant(() => ({ id, name: props.tab.name, projectName: props.tab.projectName }));
// The tab's menu, over this page, ends it.
defineExpose({ writer: { grant } });
const text = useDraft(`chat:${props.tab.project}:${id}`);
const sending = ref(false);
// The composer's mic: what is said goes into the box, never sent by itself; the take goes with the grant.
const voice = useVoice({
  project: () => props.tab.project,
  put: (said) => {
    text.value = joined(text.value, said);
    grant.touch();
  },
});
watch(grant.on, (on) => {
  if (!on) voice.cancel();
});
const pictures = usePictures(id, { tab: () => props.tab, grant, ready: () => ready && !ended.value, text });
const shots = computed(() => pictures.tray.images);

async function send(): Promise<void> {
  const body = text.value.trim();
  const sent = [...shots.value];
  if ((!body && !sent.length) || sending.value || pictures.tray.picking) return;
  sending.value = true;
  const done = await ask("chat.send", sent.length ? { tab: id, text: body, images: sent.map((each) => each.data) } : { tab: id, text: body });
  sending.value = false;
  if (done) {
    if (body) mine.push(body);
    if (sent.length) withShots = [...withShots, { text: body, images: sent }].slice(-3);
    pictures.tray.images = shots.value.filter((each) => !sent.includes(each));
    text.value = "";
    grant.touch();
    toBottom();
  }
}
// What this phone sent and the agent never took goes back into the box, before what is typed there.
const mine: string[] = [];
// The last messages that carried pictures, for the same.
let withShots: { text: string; images: Picture[] }[] = [];
watch(
  () => model.returned.length,
  () => {
    for (const said of model.returned.splice(0)) {
      const back = withShots.filter((each) => (each.text ? said.includes(each.text) : !said.trim()));
      if (back.length) {
        pictures.tray.images = [...back.flatMap((each) => each.images), ...shots.value].slice(0, PICTURES_MAX);
        withShots = withShots.filter((each) => !back.includes(each));
      }
      const own = mine.filter((each) => said.includes(each) && !text.value.includes(each));
      if (own.length) text.value = [...new Set(own), text.value.trim()].filter(Boolean).join("\n\n");
    }
  },
);
async function stop(): Promise<void> {
  grant.touch();
  await ask("chat.stop", { tab: id });
}
</script>

<template>
  <div class="body" style="gap:9px">
    <div ref="msgs" style="flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:9px;padding-bottom:4px">
      <button v-if="cursor !== null && cursor !== undefined" type="button" data-h="btn" data-quiet data-cut="5" style="height:36px;flex:none;align-self:center" :disabled="olderBusy" @click="older">{{ t("term.chat.older") }}</button>
      <div v-if="failed" class="row2" style="align-items:center;flex:none"><span class="hint" style="flex:1">{{ t("term.failed") }}</span><button type="button" data-h="btn" data-cut="5" style="height:36px;flex:none" @click="open">{{ t("term.retry") }}</button></div>
      <p v-else-if="!blocks.length && ready" class="hint" style="padding:6px">{{ t("term.chat.empty") }}</p>

      <template v-for="block in blocks" :key="block.key">
        <div v-if="block.k === 'user'" class="msg-u" data-h="card" data-cut="6" style="white-space:pre-wrap;overflow-wrap:anywhere;flex:none"><span v-if="block.images" class="shots"><Icon name="image" :size="14" />{{ t("pic.count", { n: block.images }) }}</span><span v-for="(file, at) in block.files" :key="`${at}${file}`" class="shots"><Icon name="file" :size="14" />{{ file }}</span>{{ block.text }}<span v-if="block.queued" class="shots">{{ t("term.chat.queued") }}</span></div>
        <div v-else-if="block.k === 'note'" class="note" :class="block.level" :role="block.level === 'error' ? 'alert' : undefined">
          <Icon name="info" :size="15" /><span>{{ block.text }}<span v-if="block.detail" class="detail">{{ block.detail }}</span></span>
        </div>
        <section v-else-if="block.k === 'tools'" data-h="card" data-cut="6" style="padding:4px 2px;flex:none">
          <div v-for="item in block.items" :key="item.key" class="tl">
            <ChatIcon :name="iconOf(item.name)" :size="14" /><span lang="en" :class="{ 'bad-t': item.bad }">{{ item.name }}</span><span class="mono">{{ item.target }}</span>
          </div>
        </section>
        <div v-else class="md" style="padding:0 4px;flex:none;user-select:text;overflow-wrap:anywhere">
          <template v-for="(para, at) in paragraphs(block.text)" :key="at">
            <div v-if="para.code" class="scr" data-h="card" data-cut="4" style="margin:0 0 8px;overflow-x:auto;white-space:pre">{{ para.text }}</div>
            <p v-else style="white-space:pre-wrap"><template v-for="(piece, k) in pieces(para.text)" :key="k"><code v-if="piece.t === 'code'">{{ piece.s }}</code><b v-else-if="piece.t === 'b'">{{ piece.s }}</b><template v-else>{{ piece.s }}</template></template></p>
          </template>
        </div>
      </template>
    </div>

    <!-- What the agent is at, over the composer, as the Mac's chat draws it: the ring a working tab
         has, a light sweeping over its words, how long the turn has run; and what the chat holds. -->
    <div v-if="retry" class="note warning" role="status" style="padding:0 4px"><Icon name="clock" :size="15" /><span>{{ retry }}</span></div>
    <div v-if="lineShown && !ended" class="cline" :data-agent="tone">
      <div v-if="phase" class="cphase" role="status">
        <ClaudeDot :live="{ phase: 'working', text: '' }" />
        <span class="words shimmer">
          <span v-for="each in phaseWords" :key="each" class="width" aria-hidden="true">{{ each }}</span>
          <span class="text">{{ phase }}</span>
          <span class="band" aria-hidden="true"><span class="lit">{{ phase }}</span></span>
        </span>
        <span v-if="elapsed" class="since">{{ elapsed }}</span>
      </div>
      <span style="flex:1"></span>
      <span v-if="counts.tasks" class="cnt" :aria-label="t('term.chat.tasks', { n: counts.tasks })"><ChatIcon name="agent" :size="13" /><span class="word">{{ t("term.chat.tasks", { n: counts.tasks }) }}</span><span class="num">{{ counts.tasks }}</span></span>
      <span v-if="counts.files" class="cnt" :aria-label="t('term.chat.files', { n: counts.files })"><ChatIcon name="pencil" :size="13" /><span class="word">{{ t("term.chat.files", { n: counts.files }) }}</span><span class="num">{{ counts.files }}</span></span>
      <span v-if="counts.commands" class="cnt" :aria-label="t('term.chat.commands', { n: counts.commands })"><ChatIcon name="terminal" :size="13" /><span class="word">{{ t("term.chat.commands", { n: counts.commands }) }}</span><span class="num">{{ counts.commands }}</span></span>
    </div>

    <!-- a request of the agent's -->
    <section v-if="card && !ended" data-h="card" :data-tone="tone" data-cut="6" class="pad" style="flex:none;max-height:62%;overflow-y:auto">
      <ChatAsk :key="card.requestId" :card="card" :tone="tone" :can="mayAnswer && !answering" :full="macTakesAll" :modes="model.modes" @answer="answer" />
      <p v-if="!mayAnswer" class="hint" style="margin:8px 0 0">{{ t("term.chat.needsWrite") }}</p>
    </section>

    <p v-if="ended" class="hint" style="padding:2px 6px 8px;flex:none">{{ t("term.chat.ended") }}</p>

    <Pictures v-if="shots.length && !ended" :images="shots" @drop="pictures.drop" />

    <template v-if="ended"></template>
    <template v-else-if="grant.on.value">
      <label data-h="field" class="fld area" data-cut="5" style="min-height:70px;flex:none"><textarea v-model="text" :placeholder="t('term.chat.ph')" autocomplete="off" autocorrect="on" autocapitalize="sentences" spellcheck="false" style="height:50px" @input="grant.touch()"></textarea></label>
      <VoiceTake v-if="voice.on.value" :voice="voice" :tone="tone" />
      <div class="row2" style="margin-bottom:12px;flex:none">
        <Mic v-if="voice.on.value" :voice="voice" />
        <button v-if="pictures.can()" type="button" class="big" data-h="btn" data-cut="6" style="flex:none;width:52px;padding:0!important" :aria-label="t('pic.add')" :disabled="sending || pictures.tray.picking || shots.length >= PICTURES_MAX" @click="pictures.pick()"><Icon name="image" :size="18" /></button>
        <button v-if="model.running" type="button" class="big" data-h="btn" data-cut="6" style="flex:none" @click="stop"><Icon name="stop" :size="15" />{{ t("term.chat.stop") }}</button>
        <button type="button" class="big" data-h="btn" data-primary :data-tone="tone" data-cut="6" :disabled="(!text.trim() && !shots.length) || sending || pictures.tray.picking" @click="send"><Icon name="send" :size="16" />{{ t("common.send") }}</button>
      </div>
    </template>

    <div v-else-if="canWrite" style="display:flex;gap:8px;align-items:center;flex:none;margin-bottom:12px">
      <button type="button" class="big" data-h="btn" data-primary :data-tone="tone" data-cut="6" style="flex:1" :disabled="grant.busy.value" @click="grant.open()"><Icon name="shield" :size="16" />{{ t("term.open") }}</button>
    </div>
    <div v-else style="display:flex;align-items:center;gap:7px;color:var(--muted);font-size:calc(var(--fs)*13px);padding:0 6px 12px;flex:none"><Icon name="eye" :size="16" />{{ t("term.watching") }}</div>
  </div>
</template>

<style scoped>
/* A phone on its side with its keyboard up: the box and its buttons are one line. */
@media (max-height: 340px) and (min-width: 540px) {
  .area { min-height: 46px !important; }
  .area textarea { height: 26px !important; }
  .cline { display: none !important; }
  .area { margin: 0 358px 12px 0; }
  .area ~ .row2 { position: absolute; right: 14px; bottom: 10px; width: 350px; }
}
.shots { display: flex; align-items: center; gap: 6px; font-size: calc(var(--fs) * 13px); color: var(--muted); }
/* What the chat says beside the talk: a notice, a failure, why the turn waits. */
.note { display: flex; gap: 8px; flex: none; padding: 2px 6px; font-size: calc(var(--fs) * 13px); line-height: 1.45; color: var(--muted); white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; }
.note > :first-child { flex: none; margin-top: 2px; }
.note.warning { color: var(--warn-text); }
.note.error { color: var(--bad-text); }
.note .detail { display: block; margin-top: 2px; color: var(--muted); }
/* The line over the composer (the Mac's chat's status line): its words cut first, the counts stay. */
.cline { display: flex; align-items: center; gap: 12px; min-height: 24px; padding: 0 4px; flex: none; font-size: calc(var(--fs) * 13px); color: var(--muted); --tone-text: var(--claude-text); }
.cline[data-agent="codex"] { --tone-text: var(--codex-text); --claude: var(--codex); }
.cline[data-agent="antigravity"] { --tone-text: var(--antigravity-text); --claude: var(--antigravity); }
.cphase { display: flex; align-items: center; gap: 8px; min-width: 0; overflow: hidden; white-space: nowrap; }
.cphase .words { display: grid; min-width: 0; overflow: hidden; }
.cphase .words > .text, .cphase .words > .width { grid-area: 1 / 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.cphase .words > .width { visibility: hidden; }
.since { color: var(--faint); font-variant-numeric: tabular-nums; }
.cnt { display: inline-flex; align-items: center; gap: 5px; flex: none; white-space: nowrap; font-variant-numeric: tabular-nums; }
/* A phone's line is narrow: the counts by their numbers, their words where the line has room. */
.cline { container-type: inline-size; }
.cnt .word { display: none; }
@container (min-width: 470px) {
  .cnt .word { display: inline; }
  .cnt .num { display: none; }
}

/* The words dimmed, a band of their full colour sweeping over them: the same words seen through a
   window that slides across while they slide back as far, so they stand still. Only transforms
   move (the Mac's own, ChatView.vue's `.shimmer`). */
.shimmer { position: relative; color: color-mix(in srgb, var(--tone-text) 50%, transparent); }
.band { position: absolute; inset: 0; pointer-events: none; -webkit-mask: linear-gradient(90deg, transparent, #000 50%, transparent) 0 0 / 90% 100% no-repeat; mask: linear-gradient(90deg, transparent, #000 50%, transparent) 0 0 / 90% 100% no-repeat; animation: shimmer-band 2s linear infinite; }
.lit { position: absolute; inset: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--tone-text); animation: shimmer-lit 2s linear infinite; }
@supports (mix-blend-mode: plus-lighter) {
  .shimmer { isolation: isolate; }
  .band { mix-blend-mode: plus-lighter; }
  .lit { color: color-mix(in srgb, var(--tone-text) 50%, transparent); }
}
@keyframes shimmer-band { from { transform: translateX(-95%); } to { transform: translateX(105%); } }
@keyframes shimmer-lit { from { transform: translateX(95%); } to { transform: translateX(-105%); } }
:root.calm .shimmer { color: var(--tone-text); }
:root.calm .band { display: none; }
@media (prefers-reduced-motion: reduce) {
  .shimmer { color: var(--tone-text); }
  .band { display: none; }
}
</style>
