<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import Icon from "@pw/components/Icon.vue";
import AgentMark from "@pw/components/AgentMark.vue";
import ChatIcon from "@pw/window/chat/ChatIcon.vue";
import Mic from "../parts/Mic.vue";
import VoiceTake from "../parts/VoiceTake.vue";
import { t } from "../lib/i18n";
import { joined, useVoice } from "../lib/voice";
import { ask, canWrite, onEv, sign } from "../lib/store";
import { agentOf, applyFrame, isCardKind, newChat, paragraphs, pieces, targetOf, useGrant, type ChatCard, type ChatEntry } from "../lib/term";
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
    for (const frame of part.frames) applyFrame(model, frame, tools);
  }
  queue = [];
  if (stay) toBottom();
}

async function open(): Promise<void> {
  failed.value = false;
  const reply = await ask<{ frames: any[]; seq: number; cursor?: unknown; older?: unknown; pending?: { request_id: string; request: any }[] }>("chat.open", { tab: id });
  if (!reply) {
    failed.value = true;
    return;
  }
  for (const frame of reply.frames ?? []) applyFrame(model, frame, tools);
  // The cards still open are the Mac's word, as the window takes them: one whose frame went past
  // in a dropped queue is shown all the same.
  if (Array.isArray(reply.pending)) {
    model.pending.splice(0, model.pending.length, ...reply.pending.filter((each) => isCardKind(each?.request?.subtype)).map((each) => ({ requestId: String(each.request_id), request: each.request })));
  }
  cursor.value = reply.cursor ?? null;
  last = reply.seq;
  ready = true;
  flush();
  toBottom();
}

async function older(): Promise<void> {
  if (cursor.value === null || cursor.value === undefined || olderBusy.value) return;
  olderBusy.value = true;
  const reply = await ask<{ frames: any[]; cursor: unknown }>("chat.older", { tab: id, cursor: cursor.value });
  olderBusy.value = false;
  if (!reply) return;
  const before = msgs.value?.scrollHeight ?? 0;
  const part = newChat();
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
    if (data.tab !== id || ended.value) return;
    queue = [];
    ready = false;
    last = -1;
    model.entries.splice(0);
    model.pending.splice(0);
    model.running = false;
    model.seen.clear();
    tools.clear();
    void open();
  }),
  onEv("chat-exit", (data: { tab: number }) => {
    if (data.tab === id) {
      ended.value = true;
      model.running = false;
      void grant.end();
    }
  }),
];
onMounted(() => void open());
onBeforeUnmount(() => {
  offs.forEach((off) => off());
  void ask("chat.unwatch", { tab: id });
});

/* ---------- what the chat shows ---------- */

type Block = { k: "user" | "text"; key: string; text: string } | { k: "tools"; key: string; items: (ChatEntry & { k: "tool" })[] };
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

const card = computed<ChatCard | null>(() => model.pending[0] ?? null);
const isTool = computed(() => card.value?.request?.subtype === "can_use_tool");
const isQuestion = computed(() => isTool.value && card.value?.request?.tool_name === "AskUserQuestion");

// What a permission card shows, whole: every field of the tool's input, none cut. A request whose
// tool or input is not one of these shapes is not offered for Allow here: it is answered on the Mac.
const PRIMITIVE = (value: unknown) => typeof value === "string" || typeof value === "number" || typeof value === "boolean";
const SHAPES: Record<string, string[]> = {
  Bash: ["command", "description", "timeout", "run_in_background", "dangerouslyDisableSandbox"],
  Edit: ["file_path", "old_string", "new_string", "replace_all"],
  MultiEdit: ["file_path", "edits"],
  Write: ["file_path", "content"],
  NotebookEdit: ["notebook_path", "new_source", "cell_id", "cell_type", "edit_mode"],
  Read: ["file_path", "offset", "limit"],
  Glob: ["pattern", "path"],
  Grep: ["pattern", "path", "glob", "type", "output_mode", "-i", "-n", "-A", "-B", "-C", "multiline", "head_limit", "offset"],
  WebFetch: ["url", "prompt"],
  WebSearch: ["query", "allowed_domains", "blocked_domains"],
};
const EDIT_KEYS = ["old_string", "new_string", "replace_all"];

type Part = { label: string; text: string; code: boolean };

/** The fields of a request's input as parts, or null when its shape is not one the phone can show whole. */
function shown(request: any): Part[] | null {
  const input = request?.input;
  const allowed = SHAPES[String(request?.tool_name ?? "")];
  if (!allowed || !input || typeof input !== "object" || Array.isArray(input)) return null;
  const keys = Object.keys(input);
  if (!keys.length || keys.some((key) => !allowed.includes(key))) return null;
  const parts: Part[] = [];
  for (const key of keys) {
    const value = input[key];
    if (PRIMITIVE(value)) parts.push({ label: key, text: String(value), code: true });
    else if (Array.isArray(value) && key !== "edits" && value.every((each) => typeof each === "string")) parts.push({ label: key, text: value.join("\n"), code: true });
    else if (key === "edits" && Array.isArray(value) && value.length && value.every((edit) => edit && typeof edit === "object" && !Array.isArray(edit) && Object.keys(edit).every((k) => EDIT_KEYS.includes(k)) && typeof edit.old_string === "string" && typeof edit.new_string === "string")) {
      value.forEach((edit: Record<string, unknown>, at: number) => {
        parts.push({ label: `edits[${at + 1}].old_string`, text: String(edit.old_string), code: true });
        parts.push({ label: `edits[${at + 1}].new_string`, text: String(edit.new_string), code: true });
        if (edit.replace_all !== undefined) parts.push({ label: `edits[${at + 1}].replace_all`, text: String(edit.replace_all), code: true });
      });
    } else return null;
  }
  return parts;
}
// A command tool whose command is empty shows nothing to allow: Deny stays, Allow is not offered.
const COMMAND_TOOLS = new Set(["Bash", "Shell", "shell", "local_shell", "exec_command"]);
const blind = computed(() => {
  const request = card.value?.request;
  if (!isTool.value || isQuestion.value || !COMMAND_TOOLS.has(String(request?.tool_name ?? ""))) return false;
  const input = request?.input ?? {};
  return !String(input.command ?? input.cmd ?? "").trim();
});
const parts = computed(() => (isTool.value && !isQuestion.value ? shown(card.value?.request) : null));
const questions = computed<string[]>(() => {
  const list = card.value?.request?.input?.questions;
  return Array.isArray(list) ? list.map((each: any) => String(each?.question ?? "")).filter(Boolean) : [];
});

async function answer(allow: boolean): Promise<void> {
  const open = card.value;
  if (!open) return;
  const what = allow ? { kind: "allow" } : { kind: "deny", message: "", interrupt: false };
  const done = await sign("chat.answer", { tab: id, request: open.requestId, answer: what }, t(allow ? "term.chat.bio.allow" : "term.chat.bio.deny"), `${props.tab.projectName} · ${open.request.tool_name ?? ""} ${targetOf(open.request.input)}`.trim());
  if (done) {
    const at = model.pending.findIndex((each) => each.requestId === open.requestId);
    if (at >= 0) model.pending.splice(at, 1);
  }
}

/* ---------- writing ---------- */

const grant = useGrant(() => ({ id, name: props.tab.name, projectName: props.tab.projectName }));
const text = ref("");
const sending = ref(false);
// The composer's mic: what is said goes into the box, never sent by itself; the take goes with the lease.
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

async function send(): Promise<void> {
  const body = text.value.trim();
  if (!body || sending.value) return;
  sending.value = true;
  const done = await ask("chat.send", { tab: id, text: body });
  sending.value = false;
  if (done) {
    text.value = "";
    grant.touch();
    model.running = true;
    toBottom();
  }
}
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
        <div v-if="block.k === 'user'" class="msg-u" data-h="card" data-cut="6" style="white-space:pre-wrap;overflow-wrap:anywhere;flex:none">{{ block.text }}</div>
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
      <p v-if="model.running" class="hint" style="padding:0 6px;flex:none">{{ t("term.chat.running") }}</p>
    </div>

    <!-- a request of the agent's -->
    <section v-if="card && !ended" data-h="card" :data-tone="tone" data-cut="6" class="pad col" style="gap:8px;flex:none;max-height:62%;overflow-y:auto">
      <div style="display:flex;align-items:center;gap:9px">
        <AgentMark v-if="tone" :agent="tone" :size="15" />
        <span class="strong-t" style="font-weight:600;flex:1">{{ isQuestion ? t("term.dialog.asking") : t("term.dialog.permission") }}<template v-if="isTool && !isQuestion"> · <span lang="en">{{ card.request.tool_name }}</span></template></span>
      </div>
      <template v-if="isTool && !isQuestion">
        <template v-if="parts">
          <div v-for="(part, at) in parts" :key="at" class="col" style="gap:3px">
            <div class="mono faint-t" style="font-size:11.5px"><span lang="en">{{ part.label }}</span></div>
            <div class="scr" data-h="card" data-cut="4" style="font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere;overflow-x:auto;max-height:none">{{ part.text }}</div>
          </div>
        </template>
        <p v-if="card.request.decision_reason || card.request.description" class="p s" style="color:var(--ink)">{{ card.request.decision_reason || card.request.description }}</p>
        <p v-if="!parts || blind" class="hint">{{ t("term.chat.onMac") }}</p>
        <div v-if="parts && canWrite" class="row2">
          <button type="button" class="big" data-h="btn" data-tone="bad" data-cut="6" @click="answer(false)">{{ t("term.chat.deny") }}</button>
          <button v-if="!blind" type="button" class="big" data-h="btn" data-primary :data-tone="tone" data-cut="6" @click="answer(true)"><Icon name="shield" :size="16" />{{ t("term.chat.allow") }}</button>
        </div>
        <p v-else-if="parts" class="hint">{{ t("term.chat.needsWrite") }}</p>
      </template>
      <template v-else>
        <p v-for="(question, at) in questions" :key="at" class="p s" style="color:var(--ink)">{{ question }}</p>
        <p class="hint">{{ t("term.chat.onMac") }}</p>
      </template>
    </section>

    <p v-if="ended" class="hint" style="padding:2px 6px 8px;flex:none">{{ t("term.chat.ended") }}</p>

    <template v-else-if="grant.on.value">
      <div class="lease" data-h="card" data-tone="run" data-cut="5" style="flex:none"><span data-h="dot" data-tone="run" data-pulse></span><span style="flex:1;color:var(--ink)">{{ t("term.lease") }}</span><span class="mono">{{ grant.left.value }}</span><button type="button" data-h="btn" data-quiet data-cut="4" style="height:30px" @click="grant.end()">{{ t("term.end") }}</button></div>
      <label data-h="field" class="fld area" data-cut="5" style="min-height:70px;flex:none"><textarea v-model="text" :placeholder="t('term.chat.ph')" autocomplete="off" autocorrect="on" autocapitalize="sentences" spellcheck="false" style="height:50px" @input="grant.touch()"></textarea></label>
      <VoiceTake v-if="voice.on.value" :voice="voice" :tone="tone" />
      <div class="row2" style="margin-bottom:12px;flex:none">
        <Mic v-if="voice.on.value" :voice="voice" />
        <button v-if="model.running" type="button" class="big" data-h="btn" data-cut="6" style="flex:none" @click="stop"><Icon name="stop" :size="15" />{{ t("term.chat.stop") }}</button>
        <button type="button" class="big" data-h="btn" data-primary :data-tone="tone" data-cut="6" :disabled="!text.trim() || sending" @click="send"><Icon name="send" :size="16" />{{ t("common.send") }}</button>
      </div>
    </template>

    <div v-else-if="canWrite" style="display:flex;gap:8px;align-items:center;flex:none;margin-bottom:12px">
      <span style="display:flex;align-items:center;gap:7px;color:var(--muted);font-size:13px;padding:0 6px;flex:1"><Icon name="eye" :size="16" />{{ t("term.watching") }}</span>
      <button type="button" class="big" data-h="btn" data-primary :data-tone="tone" data-cut="6" style="flex:1.4" :disabled="grant.busy.value" @click="grant.open()"><Icon name="shield" :size="16" />{{ t("term.open") }}</button>
    </div>
    <div v-else style="display:flex;align-items:center;gap:7px;color:var(--muted);font-size:13px;padding:0 6px 12px;flex:none"><Icon name="eye" :size="16" />{{ t("term.watching") }}</div>
  </div>
</template>
