// What the terminal views share: the xterm that shows a tab, the phone's own size, the write grant
// (its lease and its end), the keys of the extra rows and the chat's frames made into rows.

import { computed, onUnmounted, reactive, ref, watch } from "vue";
import { Terminal, type ITheme } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { t } from "./i18n";
import { agentName as nameOf, clock } from "./format";
import type { Agent } from "@pw/lib/types";
import { ask, onEv, rights, sign, tell, toast, view } from "./store";
import type { TabKind, TabRow } from "./types";

/* ---------- xterm ---------- */

// The desktop's dark theme (`THEMES.dark` in the app's `src/lib/terminals.ts`), as plain values.
export const THEME: ITheme = {
  background: "#0b0c0f",
  foreground: "#c9ced6",
  cursor: "#e6e8eb",
  cursorAccent: "#0b0c0f",
  selectionBackground: "rgba(115, 201, 145, 0.28)",
  black: "#1c1f25",
  red: "#f28b8b",
  green: "#73c991",
  yellow: "#e5c07b",
  blue: "#7aa2f7",
  magenta: "#c49ef0",
  cyan: "#6fc6d9",
  white: "#c7ccd3",
  brightBlack: "#5c626c",
  brightRed: "#ff9e9e",
  brightGreen: "#8fdcaa",
  brightYellow: "#f0d08e",
  brightBlue: "#94b6ff",
  brightMagenta: "#d6b4ff",
  brightCyan: "#8ad9e8",
  brightWhite: "#f2f3f5",
};

export const FONT = '"Geist Mono Variable", monospace';
export const FONT_SIZE = 12;
export const MIN_FONT = 9;
const LINE = 1.2;
// What a cell of Geist Mono takes at 12px before a terminal is up to measure.
const CELL_W = 7.2;
const CELL_H = 15;

/** A terminal that only shows: nothing typed into it, a carriage return never turned into a line feed. */
export function makeTerm(el: HTMLElement, cols: number, rows: number, fontSize = FONT_SIZE): Terminal {
  const term = new Terminal({
    cols,
    rows,
    disableStdin: true,
    convertEol: false,
    cursorBlink: false,
    fontFamily: FONT,
    fontSize,
    lineHeight: LINE,
    scrollback: 5000,
    theme: THEME,
    allowProposedApi: false,
  });
  term.open(el);
  return term;
}

/** One cell of `term`, as drawn now. */
export function cellOf(term: Terminal): { w: number; h: number } {
  const screen = term.element?.querySelector<HTMLElement>(".xterm-screen");
  if (!screen || !term.cols || !term.rows || !screen.offsetWidth) return { w: CELL_W, h: CELL_H };
  return { w: screen.offsetWidth / term.cols, h: screen.offsetHeight / term.rows };
}

/** The columns and rows the phone's screen holds at 12px, for a tab it opens or fits. */
export function phoneGrid(): { cols: number; rows: number } {
  const land = window.innerWidth > window.innerHeight;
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
 * The write grant of one tab: asked with the biometric prompt, counted down on the lease strip
 * (the sooner of its idle end, reset by each key, and its total end), closed by the Mac's
 * `grant-end` or by the user's Bitir.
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

  /** The user's Bitir. */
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

  return { on, left, remaining, busy, open, end, touch };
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
  | { k: "user"; key: string; text: string; images?: number; uuid?: string }
  | { k: "text"; key: string; text: string }
  | { k: "tool"; key: string; id: string; name: string; target: string; bad: boolean; done: boolean; paths: string[] };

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
};

export const newChat = (): ChatModel => reactive({ entries: [], pending: [], running: false, seen: new Set<string>(), phase: "thinking", turnBegan: null, returned: [] }) as ChatModel;

/** Sets the chat running or not; a turn this phone saw begin is timed from that moment. */
export function setRunning(model: ChatModel, running: boolean, live: boolean): void {
  if (running && !model.running) {
    model.phase = "thinking";
    if (live) model.turnBegan = Date.now();
  }
  if (!running) model.turnBegan = null;
  model.running = running;
}

/** The files a tool changes: its own path, or each of a Codex patch's. */
function pathsOf(name: string, input: any): string[] {
  if (!input || typeof input !== "object") return [];
  if (name === "ApplyPatch" && Array.isArray(input.changes)) return input.changes.map((each: any) => String(each?.path ?? "")).filter(Boolean);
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
      const text = userText(content).trim();
      const images = Array.isArray(content) ? content.filter((block) => block?.type === "image").length : 0;
      if (!text && !images) return;
      if (frame.uuid) {
        if (model.seen.has(frame.uuid)) return;
        model.seen.add(frame.uuid);
      }
      const last = model.entries[model.entries.length - 1];
      if (text && last && last.k === "user" && last.text === text) return;
      model.entries.push({ k: "user", key: keyOf("u"), text, images, uuid: frame.uuid });
      setRunning(model, true, live);
      return;
    }
    case "assistant": {
      if (frame.uuid) {
        if (model.seen.has(frame.uuid)) return;
        model.seen.add(frame.uuid);
      }
      const blocks = Array.isArray(frame.message?.content) ? frame.message.content : [];
      for (const block of blocks) {
        if (block?.type === "text" && typeof block.text === "string" && block.text.trim()) {
          model.entries.push({ k: "text", key: keyOf("a"), text: block.text.trim() });
          model.phase = "thinking";
        } else if (block?.type === "tool_use" || block?.type === "server_tool_use") {
          const name = String(block.name ?? "");
          const entry = { k: "tool" as const, key: keyOf("t"), id: String(block.id ?? ""), name, target: targetOf(block.input), bad: false, done: false, paths: pathsOf(name, block.input) };
          model.phase = "working";
          model.entries.push(entry);
          if (entry.id) tools.set(entry.id, model.entries[model.entries.length - 1] as ChatEntry & { k: "tool" });
        }
      }
      return;
    }
    case "result":
      setRunning(model, false, live);
      return;
    case "stream_event": {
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
      if (frame.kind === "state" && typeof frame.state === "string") setRunning(model, frame.state === "running" || frame.state === "requires_action" || frame.state === "starting", live);
      else if (frame.kind === "answered") {
        const at = model.pending.findIndex((each) => each.requestId === frame.requestId);
        if (at >= 0) model.pending.splice(at, 1);
      } else if (frame.kind === "history" && Array.isArray(frame.frames)) {
        for (const each of frame.frames) applyFrame(model, each, tools, false);
      } else if (frame.kind === "sent") {
        const text = String(frame.message?.text ?? "").trim();
        const images = Array.isArray(frame.message?.images) ? frame.message.images.length : 0;
        if (frame.uuid) model.seen.add(frame.uuid);
        const last = model.entries[model.entries.length - 1];
        if (images || (text && !(last && last.k === "user" && last.text === text))) model.entries.push({ k: "user", key: keyOf("u"), text, images, uuid: frame.uuid });
        setRunning(model, true, live);
      } else if (frame.kind === "unsent" || frame.kind === "withdrawn") {
        // Messages the agent never took: out of the conversation. An `unsent`'s words go back to
        // whoever wrote them, and no turn runs for it.
        const uuids: unknown[] = Array.isArray(frame.uuids) ? frame.uuids : [];
        for (let at = model.entries.length - 1; at >= 0; at--) {
          const entry = model.entries[at];
          if (entry.k === "user" && entry.uuid && uuids.includes(entry.uuid)) model.entries.splice(at, 1);
        }
        if (frame.kind === "unsent") {
          if (live) model.returned.push(typeof frame.text === "string" ? frame.text : "");
          setRunning(model, false, live);
        }
      }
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
