// What the terminal views share: what is read off the xterm that shows a tab (made in `xterm.ts`), the
// phone's own size, the write grant (its time and its end), the keys of the extra rows and the
// chat's frames made into rows.

import { computed, onUnmounted, reactive, ref, watch } from "vue";
import type { Terminal } from "@xterm/xterm";
import { t } from "./i18n";
import { agentName as nameOf, clock } from "./format";
import type { Agent } from "@pw/lib/types";
import { ask, onEv, rights, sign, tell, toast, view } from "./store";
import type { TabKind, TabRow } from "./types";

/* ---------- the terminal's cells ---------- */

export const FONT_SIZE = 12;
export const MIN_FONT = 9;
// What a cell of Geist Mono takes at 12px before a terminal is up to measure.
const CELL_W = 7.2;
const CELL_H = 15;

/** One cell of `term`, as drawn now. */
export function cellOf(term: Terminal): { w: number; h: number } {
  const screen = term.element?.querySelector<HTMLElement>(".xterm-screen");
  if (!screen || !term.cols || !term.rows || !screen.offsetWidth) return { w: CELL_W, h: CELL_H };
  return { w: screen.offsetWidth / term.cols, h: screen.offsetHeight / term.rows };
}

/** Held on its side: a keyboard up on a small phone leaves less height than width too, and is none. */
export const onSide = (): boolean => window.innerWidth > window.innerHeight && window.innerWidth >= 540;

/** The columns and rows the phone's screen holds at 12px, for a tab it opens or fits. */
export function phoneGrid(): { cols: number; rows: number } {
  const land = onSide();
  const cols = Math.floor((window.innerWidth - (land ? 40 : 44)) / CELL_W);
  const rows = Math.floor((window.innerHeight - (land ? 150 : 380)) / CELL_H);
  return { cols: Math.max(20, Math.min(cols, 300)), rows: Math.max(8, Math.min(rows, 80)) };
}

/** The whole text of the terminal's buffer, trailing blanks off. */
export function bufferText(term: Terminal): string {
  const buffer = term.buffer.active;
  const lines: string[] = [];
  for (let at = 0; at < buffer.length; at++) lines.push(buffer.getLine(at)?.translateToString(true) ?? "");
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  return lines.join("\n");
}

/* ---------- kinds and states ---------- */

export const isChat = (kind: TabKind | undefined | null) => kind === "chat" || kind === "codex-chat" || kind === "antigravity-chat";
export const agentOf = (kind: TabKind): Agent | null =>
  kind === "claude" || kind === "chat" ? "claude" : kind === "codex" || kind === "codex-chat" ? "codex" : kind === "antigravity" || kind === "antigravity-chat" ? "antigravity" : null;
export const agentName = (kind: TabKind) => {
  const agent = agentOf(kind);
  return agent ? nameOf(agent) : t("term.kind.shell");
};
export const kindName = (kind: TabKind) => (kind === "shell" ? t("term.kind.shell") : isChat(kind) ? t("term.kind.chat") : t("term.kind.terminal"));
/** A tab whose agent shows a dialog: raw keys are never written to it. */
export const asks = (tab: TabRow | null | undefined) => tab?.state === "permission" || tab?.state === "asking";
/** A tab whose agent is at work: the Mac asks again before it closes it. */
export const atWork = (tab: TabRow | null | undefined) => asks(tab) || tab?.state === "working" || tab?.state === "background";

/* ---------- the write grant ---------- */

type Grant = { idle: number | null; max: number | null };

/**
 * The write grant of one tab: asked with the biometric prompt, its time left said in the tab's menu
 * (the sooner of its idle end, reset by each key, and its total end), closed by the Mac's
 * `grant-end` or by the user's word in that menu.
 */
export function useGrant(tab: () => { id: number; name: string; projectName: string }) {
  const on = ref(false);
  const now = ref(Date.now());
  const startedAt = ref(0);
  const touchedAt = ref(0);
  const limits = ref<Grant>({ idle: null, max: null });
  const busy = ref(false);
  // Counts the times the screen was left or the rights changed: an open begun before the latest is stale.
  let cuts = 0;

  const timer = window.setInterval(() => {
    now.value = Date.now();
    if (on.value && remaining.value !== null && remaining.value < -4000) on.value = false;
  }, 1000);

  /** ms left, or null when neither limit is set. */
  const remaining = computed<number | null>(() => {
    const ends: number[] = [];
    if (limits.value.idle !== null) ends.push(touchedAt.value + limits.value.idle * 60000);
    if (limits.value.max !== null) ends.push(startedAt.value + limits.value.max * 60000);
    return ends.length ? Math.min(...ends) - now.value : null;
  });
  const left = computed(() => (remaining.value === null ? "∞" : clock(Math.max(0, remaining.value))));

  async function open(): Promise<boolean> {
    if (on.value) return true;
    if (busy.value) return false;
    busy.value = true;
    const info = tab();
    const began = cuts;
    const reply = await sign<Grant>("tab.write", { tab: info.id, on: true }, t("term.bio.title"), `${info.projectName} · ${info.name}`);
    busy.value = false;
    if (!reply) return false;
    if (began !== cuts) {
      // The app was suspended while the open was in flight: never shown as on, ended on the Mac.
      void tell("tab.write", { tab: info.id, on: false });
      return false;
    }
    limits.value = { idle: reply.idle ?? null, max: reply.max ?? null };
    startedAt.value = touchedAt.value = Date.now();
    now.value = Date.now();
    on.value = true;
    return true;
  }

  /** The user's word in the tab's menu. */
  async function end(): Promise<void> {
    if (!on.value) return;
    on.value = false;
    await ask("tab.write", { tab: tab().id, on: false });
  }

  /** A key was sent: the idle clock starts again. */
  function touch(): void {
    touchedAt.value = Date.now();
  }

  const stop = onEv("grant-end", (data: { tab: number; why?: string }) => {
    if (data.tab !== tab().id || !on.value) return;
    on.value = false;
    if (data.why === "off") return;
    const why = ["cut", "rules", "idle", "max", "gone"].includes(data.why ?? "") ? data.why : "cut";
    toast(t(`term.end.${why}`), "warn", t("term.end.hint"));
  });

  // A grant never outlives the screen: the native side ends it on the Mac the moment the app goes
  // away, and here it is dropped the same moment, so a new one needs a new signature.
  const hidden = () => {
    if (document.visibilityState === "hidden") {
      cuts++;
      on.value = false;
    }
  };
  document.addEventListener("visibilitychange", hidden);
  // The Mac changed what this phone may do: nothing granted before is kept.
  const unwatch = watch(rights, () => {
    cuts++;
    on.value = false;
  });

  onUnmounted(() => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", hidden);
    unwatch();
    stop();
    if (on.value) void tell("tab.write", { tab: tab().id, on: false });
  });

  const limited = computed(() => remaining.value !== null);
  return { on, left, limited, remaining, busy, open, end, touch };
}

/* ---------- keys ---------- */

export const KEYS = {
  esc: "\x1b",
  tab: "\t",
  enter: "\r",
  backspace: "\x7f",
  ctrlC: "\x03",
  up: "\x1b[A",
  down: "\x1b[B",
  right: "\x1b[C",
  left: "\x1b[D",
} as const;

/** What a key the soft keyboard or a hardware keyboard sent is in a terminal, or null for one left to `input`. */
export function keyData(event: { key: string; ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean }): string | null {
  const { key } = event;
  if (event.metaKey) return null;
  const named: Record<string, string> = { Enter: KEYS.enter, Backspace: KEYS.backspace, Tab: KEYS.tab, Escape: KEYS.esc, ArrowUp: KEYS.up, ArrowDown: KEYS.down, ArrowRight: KEYS.right, ArrowLeft: KEYS.left, Delete: "\x1b[3~", Home: "\x1b[H", End: "\x1b[F", PageUp: "\x1b[5~", PageDown: "\x1b[6~" };
  if (named[key]) return event.altKey ? KEYS.esc + named[key] : named[key];
  if (key.length === 1) {
    if (event.ctrlKey) return withCtrl(key);
    if (event.altKey) return KEYS.esc + key;
  }
  return null;
}

/** Ctrl with one character: `a`…`z` and a few more are the control codes. */
export function withCtrl(data: string): string {
  if (data.length !== 1) return data;
  const code = data.toUpperCase().charCodeAt(0);
  return code >= 64 && code <= 95 ? String.fromCharCode(code - 64) : data;
}

/* ---------- a chat's frames ---------- */

export type ChatEntry =
  | { k: "user"; key: string; text: string; images?: number; /** The names of the files it carries. */ files?: string[]; uuid?: string; /** Sent during a turn and not begun yet. */ queued?: boolean }
  | { k: "text"; key: string; text: string; uuid?: string }
  | { k: "note"; key: string; level: "info" | "warning" | "error"; text: string; detail?: string }
  | { k: "tool"; key: string; id: string; name: string; target: string; bad: boolean; done: boolean; paths: string[]; uuid?: string };

/** A request that failed and is tried again: which try it is, or when the usage limit it waits for refills (ms). */
export type ChatRetry = { attempt: number | null; max: number | null; resetsAt: number | null };

export type ChatCard = { requestId: string; request: any };
/** What the agent is at while a turn runs, as the Mac's chat names it: thinking, writing, at work. */
export type ChatPhase = "thinking" | "writing" | "working";
export type ChatModel = {
  entries: ChatEntry[];
  pending: ChatCard[];
  running: boolean;
  seen: Set<string>;
  phase: ChatPhase;
  /** When the turn under way began (the Mac's word, else when this phone saw it begin); null when unknown. */
  turnBegan: number | null;
  /** The words of the messages the Mac handed back live, unsent (`unsent`), the last one's last. */
  returned: string[];
  retry: ChatRetry | null;
  /** A turn is under way by the Mac's word: a message sent now waits its turn. */
  busy: boolean;
  /** The turn's failure is told already (an API error comes as the agent's message, then as the turn's end). */
  failed: boolean;
  /** The models' names by their ids, as the Mac lists them. */
  models: Record<string, string>;
  /** The modes its agent's process offers, where they are fewer than the agent has; none named, all. */
  modes: string[];
};

export const newChat = (): ChatModel => reactive({ entries: [], pending: [], running: false, seen: new Set<string>(), phase: "thinking", turnBegan: null, returned: [], retry: null, busy: false, failed: false, models: {}, modes: [] }) as ChatModel;

/** Sets the chat running or not; a turn this phone saw begin is timed from that moment. */
export function setRunning(model: ChatModel, running: boolean, live: boolean): void {
  if (running && !model.running) {
    model.phase = "thinking";
    if (live) model.turnBegan = Date.now();
  }
  if (!running) {
    model.turnBegan = null;
    model.retry = null;
  }
  model.running = running;
}

/** The chat's state as the Mac says it. */
export function setState(model: ChatModel, state: string, live: boolean): void {
  model.busy = state === "running" || state === "requires_action";
  setRunning(model, model.busy || state === "starting", live);
}
/** The models' names, as the Mac's `info` lists them. */
export function takeModels(model: ChatModel, info: any): void {
  if (Array.isArray(info?.modes)) model.modes = info.modes.map(String);
  if (!Array.isArray(info?.models)) return;
  for (const each of info.models) if (typeof each?.value === "string" && typeof each.displayName === "string") model.models[each.value] = each.displayName;
}

/** The files a tool changes: its own path, or each of a Codex patch's. */
function pathsOf(name: string, input: any): string[] {
  if (!input || typeof input !== "object") return [];
  if (Array.isArray(input.changes)) return input.changes.map((each: any) => String(each?.path ?? "")).filter(Boolean);
  if (["Edit", "MultiEdit", "Write", "NotebookEdit"].includes(name)) return [String(input.file_path ?? input.notebook_path ?? "")].filter(Boolean);
  return [];
}

const CARD_KINDS = new Set(["can_use_tool", "elicitation", "request_user_dialog"]);
/** A control request the chat shows as a card (a tool to allow, a form, Claude Code's own dialog). */
const isCardKind = (subtype: unknown): boolean => typeof subtype === "string" && CARD_KINDS.has(subtype);
/** The cards still open as the Mac lists them (`chat.open`, `wait.get`). It names a card's request
 * `requestId` there, though the frame that brought the card says `request_id`: taken by either. */
export type OpenCard = { requestId?: string; request_id?: string; request: any };
export function openCards(list: unknown): ChatCard[] {
  if (!Array.isArray(list)) return [];
  return (list as OpenCard[]).flatMap((each) => {
    const id = each?.requestId ?? each?.request_id;
    return typeof id === "string" && id && isCardKind(each.request?.subtype) ? [{ requestId: id, request: each.request }] : [];
  });
}
const clip = (text: string, n: number) => (text.length > n ? `${text.slice(0, n - 1)}…` : text);

/** The short thing a tool call is about: its file, its command's first line, its pattern. */
export function targetOf(input: Record<string, any> | undefined): string {
  if (!input || typeof input !== "object") return "";
  for (const key of ["file_path", "path", "notebook_path", "command", "pattern", "url", "query", "description", "prompt"]) {
    const value = input[key];
    if (typeof value === "string" && value) return clip(value.split("\n")[0], 160);
  }
  // Several files at once: a patch's, or an Antigravity call's.
  const several = Array.isArray(input.changes) ? input.changes.map((each: any) => each?.path) : Array.isArray(input.paths) ? input.paths : [];
  const named = several.filter((each: unknown): each is string => typeof each === "string" && !!each);
  if (named.length) return clip(named.join(", "), 160);
  return "";
}

function userText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .filter((block) => block && block.type === "text" && typeof block.text === "string")
    .map((block) => block.text as string)
    .join("\n");
}

const FILE_BLOCK = /(?:^|\n\n)<file name="([^"<>\n]*)">\n([\s\S]*?)\n<\/file>(?=\n\n|$)/g;
/** A message as its sender wrote it: its words without the text files it carries (the Mac's
 * `deltaFile`), and the names of those and of its documents. */
function carried(said: string, documents: unknown): { text: string; files: string[] } {
  const files: string[] = [];
  const rest = said.replace(FILE_BLOCK, (_, name: string) => (files.push(name), ""));
  for (const each of Array.isArray(documents) ? documents : []) files.push(String(each?.name || each?.title || "PDF"));
  return { text: rest.trim(), files };
}
/** The agent's own word of an answer the user cut, written as a message of theirs. */
const INTERRUPTED = /^\[Request interrupted by user[^\]]*\]$/;
/** A queued message begins: it stands where the turn is by now. */
function begin(model: ChatModel, uuid: unknown): void {
  const at = model.entries.findIndex((entry) => entry.k === "user" && entry.uuid === uuid && entry.queued);
  if (at < 0) return;
  const [entry] = model.entries.splice(at, 1) as (ChatEntry & { k: "user" })[];
  model.entries.push({ ...entry, queued: undefined });
}
const sameMessage = (last: ChatEntry | undefined, text: string, files: string[]): boolean => last?.k === "user" && last.text === text && (last.files ?? []).join("\n") === files.join("\n");

const ERRORS = new Set(["rate_limit", "overloaded", "authentication_failed", "billing_error", "max_output_tokens", "prompt_too_long", "server_error"]);
/** A failure in the user's words, and under it what the agent said of it. */
function pushError(model: ChatModel, code: unknown, detail: string): void {
  const known = typeof code === "string" && ERRORS.has(code) ? code : "generic";
  model.entries.push({ k: "note", key: keyOf("n"), level: "error", text: t(`term.chat.err.${known}`), detail: detail.trim() || undefined });
}
/** Whether a turn's end is a failure to tell: not one the user stopped, nor one that ended well but
 * for a call auto mode couldn't check (the Mac's `lib/chat/outcome.ts`). */
function turnFailed(frame: any): boolean {
  const reason = frame.terminal_reason;
  if (typeof reason === "string" && reason.startsWith("aborted")) return false;
  const unchecked = Array.isArray(frame.permission_denials) && frame.permission_denials.some((each: any) => typeof each?.auto_mode_unchecked === "string" && each.auto_mode_unchecked);
  if (unchecked && frame.subtype === "success" && (reason === undefined || reason === "completed") && (frame.api_error_status ?? null) === null) return false;
  return frame.is_error === true || (typeof frame.subtype === "string" && frame.subtype !== "success");
}
/** Messages taken back: out of the conversation, the agent's own or (`mine`) the user's. */
function drop(model: ChatModel, uuids: unknown, mine = false): void {
  if (!Array.isArray(uuids)) return;
  for (let at = model.entries.length - 1; at >= 0; at--) {
    const entry = model.entries[at];
    if (entry.k !== "note" && (entry.k === "user") === mine && entry.uuid && uuids.includes(entry.uuid)) model.entries.splice(at, 1);
  }
}
const plain = (text: unknown): string => (typeof text === "string" ? text.replace(/\x1b\[[0-9;]*m/g, "").trim() : "");

let counter = 0;
const keyOf = (prefix: string) => `${prefix}${counter++}`;

/** Takes one frame into `model`; `tools` pairs a tool call with its result as they arrive. */
export function applyFrame(model: ChatModel, frame: any, tools: Map<string, ChatEntry & { k: "tool" }>, live = false): void {
  if (!frame || typeof frame !== "object") return;
  switch (frame.type) {
    case "user": {
      const content = frame.message?.content;
      if (Array.isArray(content)) {
        for (const block of content) {
          if (block?.type === "tool_result") {
            const tool = tools.get(block.tool_use_id);
            if (tool) {
              tool.done = true;
              if (block.is_error) tool.bad = true;
            }
            model.phase = "thinking";
          }
        }
      }
      if (frame.isSynthetic || (Array.isArray(content) && content.some((block) => block?.type === "tool_result"))) return;
      const said = userText(content).trim();
      if (INTERRUPTED.test(said)) {
        model.entries.push({ k: "note", key: keyOf("n"), level: "info", text: t("term.chat.note.interrupted") });
        return;
      }
      const { text, files } = carried(said, Array.isArray(content) ? content.filter((block) => block?.type === "document") : null);
      const images = Array.isArray(content) ? content.filter((block) => block?.type === "image").length : 0;
      if (!text && !images && !files.length) return;
      if (frame.uuid) {
        // Codex's and Antigravity's chats give a queued message back as its turn takes it.
        if (model.seen.has(frame.uuid)) return begin(model, frame.uuid);
        model.seen.add(frame.uuid);
      }
      model.failed = false;
      const last = model.entries[model.entries.length - 1];
      if ((text || files.length) && !images && sameMessage(last, text, files)) return;
      model.entries.push({ k: "user", key: keyOf("u"), text, images, files, uuid: frame.uuid });
      setRunning(model, true, live);
      return;
    }
    case "assistant": {
      const blocks = Array.isArray(frame.message?.content) ? frame.message.content : [];
      if (!frame.parent_tool_use_id) model.retry = null;
      if (frame.uuid) {
        // A Codex or an Antigravity turn gives every frame of its own the turn's id: a frame is
        // the same one only when what it holds is the same too.
        const same = `${frame.uuid} ${frame.message?.id ?? ""} ${JSON.stringify(blocks)}`;
        if (model.seen.has(same)) return;
        model.seen.add(same);
      }
      drop(model, frame.supersedes);
      if (frame.error && !frame.parent_tool_use_id) {
        model.failed = true;
        pushError(model, frame.error, userText(blocks));
        return;
      }
      for (const block of blocks) {
        if (block?.type === "text" && typeof block.text === "string" && block.text.trim()) {
          model.entries.push({ k: "text", key: keyOf("a"), text: block.text.trim(), uuid: frame.uuid });
          model.phase = "thinking";
        } else if (block?.type === "tool_use" || block?.type === "server_tool_use") {
          const name = String(block.name ?? "");
          const entry = { k: "tool" as const, key: keyOf("t"), id: String(block.id ?? ""), name, target: targetOf(block.input), bad: false, done: false, paths: pathsOf(name, block.input), uuid: frame.uuid };
          model.phase = "working";
          model.entries.push(entry);
          if (entry.id) tools.set(entry.id, model.entries[model.entries.length - 1] as ChatEntry & { k: "tool" });
        }
      }
      return;
    }
    case "result":
      if (frame.parent_tool_use_id) return;
      if (turnFailed(frame) && !model.failed) pushError(model, frame.terminal_reason ?? frame.subtype, Array.isArray(frame.errors) && frame.errors.length ? frame.errors.join("\n") : plain(frame.result));
      model.failed = false;
      setRunning(model, false, live);
      return;
    case "system": {
      const note = (level: "info" | "warning", text: string) => text && model.entries.push({ k: "note", key: keyOf("n"), level, text });
      if (frame.subtype === "api_retry") {
        const at = frame.usage_limit?.resets_at;
        const count = (value: unknown) => (typeof value === "number" ? value : null);
        if (live) model.retry = { attempt: count(frame.attempt), max: count(frame.max_retries), resetsAt: typeof at === "number" ? at * 1000 : null };
      } else if (frame.subtype === "informational") note(frame.level === "warning" ? "warning" : "info", plain(frame.content));
      else if (frame.subtype === "local_command_output") note("info", plain(frame.content));
      else if (frame.subtype === "model_refusal_fallback") {
        drop(model, frame.retracted_message_uuids);
        const name = (id: unknown) => (typeof id === "string" ? (model.models[id] ?? id) : "");
        if (frame.fallback_model) note("warning", t("term.chat.note.refusedOver", { model: name(frame.original_model), next: name(frame.fallback_model) }));
      } else if (frame.subtype === "model_refusal_no_fallback") {
        if (!model.failed) note("warning", plain(frame.content));
      } else if (frame.subtype === "session_writes_lost") {
        if (Array.isArray(frame.lost) && frame.lost.includes("transcript")) note("warning", t("term.chat.note.writesLost"));
      }
      return;
    }
    case "command_lifecycle": {
      if (!frame.command_uuid || frame.state === "queued") return;
      if (frame.state === "cancelled") drop(model, [frame.command_uuid], true);
      else begin(model, frame.command_uuid);
      return;
    }
    case "stream_event": {
      if (!frame.parent_tool_use_id) model.retry = null;
      // Only what kind of block streams in: its words are the assistant frame's, read there.
      const event = frame.event;
      const block = event?.type === "content_block_start" ? event.content_block?.type : event?.type === "content_block_delta" ? event.delta?.type : null;
      if (block === "thinking" || block === "thinking_delta") model.phase = "thinking";
      else if (block === "text" || block === "text_delta") model.phase = "writing";
      else if (block === "tool_use" || block === "input_json_delta") model.phase = "working";
      return;
    }
    case "control_request": {
      const request = frame.request;
      if (!request || !CARD_KINDS.has(request.subtype) || model.pending.some((each) => each.requestId === frame.request_id)) return;
      model.pending.push({ requestId: String(frame.request_id), request });
      return;
    }
    case "control_cancel_request": {
      const at = model.pending.findIndex((each) => each.requestId === frame.request_id);
      if (at >= 0) model.pending.splice(at, 1);
      return;
    }
    case "pitwall": {
      if (frame.kind === "state" && typeof frame.state === "string") setState(model, frame.state, live);
      else if (frame.kind === "answered") {
        const at = model.pending.findIndex((each) => each.requestId === frame.requestId);
        if (at >= 0) model.pending.splice(at, 1);
      } else if (frame.kind === "history" && Array.isArray(frame.frames)) {
        for (const each of frame.frames) applyFrame(model, each, tools, false);
      } else if (frame.kind === "sent") {
        const { text, files } = carried(String(frame.message?.text ?? "").trim(), frame.message?.documents);
        const images = Array.isArray(frame.message?.images) ? frame.message.images.length : 0;
        if (frame.uuid) model.seen.add(frame.uuid);
        const last = model.entries[model.entries.length - 1];
        // Sent while a turn runs it waits in the agent's queue; `queued`: a chat taken back says so itself.
        const queued = (frame.queued === true || model.busy) && frame.message?.priority !== "now";
        if (images || ((text || files.length) && !sameMessage(last, text, files))) model.entries.push({ k: "user", key: keyOf("u"), text, images, files, uuid: frame.uuid, queued: queued || undefined });
        if (frame.queued !== true) setRunning(model, true, live);
      } else if (frame.kind === "unsent" || frame.kind === "withdrawn") {
        // Messages the agent never took: out of the conversation. An `unsent`'s words go back to
        // whoever wrote them, and no turn runs for it.
        drop(model, frame.uuids, true);
        if (frame.kind === "unsent") {
          if (live) model.returned.push(typeof frame.text === "string" ? frame.text : "");
          if (!model.busy) setRunning(model, false, live);
        }
      } else if (frame.kind === "error") pushError(model, frame.reason, plain(frame.text));
      else if (frame.kind === "info") takeModels(model, frame.info);
      return;
    }
    default:
      return;
  }
}

/** A paragraph's pieces: plain, `code` and **bold**. */
export type Piece = { t: "text" | "code" | "b"; s: string };
export function pieces(text: string): Piece[] {
  const out: Piece[] = [];
  const re = /`([^`\n]+)`|\*\*([^*\n]+)\*\*/g;
  let at = 0;
  for (let hit = re.exec(text); hit; hit = re.exec(text)) {
    if (hit.index > at) out.push({ t: "text", s: text.slice(at, hit.index) });
    out.push(hit[1] !== undefined ? { t: "code", s: hit[1] } : { t: "b", s: hit[2] });
    at = hit.index + hit[0].length;
  }
  if (at < text.length) out.push({ t: "text", s: text.slice(at) });
  return out;
}

export type Para = { code: boolean; text: string };
/** An assistant's text as paragraphs (blank lines split them) and fenced code blocks. */
export function paragraphs(text: string): Para[] {
  const out: Para[] = [];
  const parts = text.split(/^```.*$/m);
  parts.forEach((part, at) => {
    if (at % 2) {
      if (part.trim()) out.push({ code: true, text: part.replace(/^\n|\n$/g, "") });
      return;
    }
    for (const para of part.split(/\n\s*\n/)) if (para.trim()) out.push({ code: false, text: para.trim() });
  });
  return out;
}

/** The project a new tab or a past session is offered for first: one whose agent waits, else one with tabs, else the first. */
export function defaultProject(): string | null {
  const list = view.value?.projects ?? [];
  const waiting = view.value?.waits.find((wait) => list.some((each) => each.key === wait.project));
  return ((waiting && list.find((each) => each.key === waiting.project)) || list.find((each) => each.tabs > 0) || list[0] || null)?.key ?? null;
}
