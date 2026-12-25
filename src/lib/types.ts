// What the Mac shows the phone (`view.sub`), as `pitwall-link/src/view.rs` writes it. Keep the two
// in step: a field added there is added here.

import type { Agent } from "@pw/lib/types";

export type Level = "watch" | "answer" | "manage";
export type TerminalRight = "off" | "watch" | "write";

export type SessionState = "working" | "asking" | "permission" | "finished" | "idle" | "resting" | "background";

export type SessionRow = {
  handle: string;
  agent: Agent;
  state: SessionState;
  since: number | null;
  tool: string | null;
  place: "pitwall" | "terminal" | "vscode" | "chat";
  /** The board card it was given, by its title (for showing, never for matching). */
  card: string | null;
  /** That card's id: the one way to tell two cards of one title apart. */
  cardId: string | null;
  tab: number | null;
  /** Its name, as its tab on the Mac shows it; `null` while it has none. A Mac before names sends no key. */
  name?: string | null;
};

export type CommandRow = {
  id: string;
  name: string;
  status: "running" | "busy" | "ok" | "failed" | "idle";
  askFirst: boolean;
};

export type ProjectRow = {
  key: string;
  name: string;
  favourite: boolean;
  /** `busy`: the Mac is starting, stopping or restarting it; it says no more than that. */
  server: "running" | "starting" | "stopped" | "crashed" | "stopping" | "busy";
  port: number | null;
  startedAt: number | null;
  issue: string | null;
  branch: string | null;
  ahead: number;
  behind: number;
  changed: number;
  sessions: SessionRow[];
  commands: CommandRow[];
  upNext: number;
  atWork: number;
  review: number;
  tabs: number;
  muted: boolean;
};

export type WaitRow = {
  handle: string;
  project: string;
  projectName: string;
  agent: Agent;
  kind: "permission" | "question" | "finished" | "blocked";
  tool: string | null;
  since: number;
  tab: number | null;
  /** Its session's name, as `SessionRow.name`. */
  name?: string | null;
};

export type FuelRow = {
  agent: Agent;
  account: string;
  session: number | null;
  sessionRefill: number | null;
  week: number | null;
  weekRefill: number | null;
  read: number | null;
};

export type LapsRow = { jobs: number; running: number; unread: number; failed: number };

export type TabKind = "shell" | "claude" | "codex" | "antigravity" | "chat" | "codex-chat" | "antigravity-chat";

export type TabRow = {
  id: number;
  project: string;
  projectName: string;
  kind: TabKind;
  name: string;
  pinned: boolean;
  state: SessionState | null;
  tool: string | null;
  byPhone: boolean;
  resting: boolean;
};

export type RunRow = {
  project: string;
  projectName: string;
  host: "github" | "bitbucket";
  run: "running" | "passed" | "failed" | "stopped" | "none";
  pull: "open" | "draft" | "approved" | "changes" | "none";
  hidden: boolean;
};

export type PhoneView = {
  mac: string;
  lang: string;
  projects: ProjectRow[];
  waits: WaitRow[];
  fuel: FuelRow[];
  laps: LapsRow;
  quiet: number | null;
  tabs: TabRow[];
  runs: RunRow[];
  delta: boolean;
  /** The canvases the agents put up, newest first (absent from a Mac before them). */
  canvases?: CanvasRow[];
  /** This phone's notices as the Mac keeps them (absent from a Mac before them). */
  notices?: NoticesRow;
  seq: number;
};

/** Whether the Mac has this phone's push address and for which events, whether it holds its news
 *  key and whether its own switch lets the lock screen name projects. Never the address. */
export type NoticesRow = { wake: boolean; events: string[]; news: boolean; names: boolean };

/** A canvas an agent put up: never its file, nor what it asks (`canvas.get`). */
export type CanvasRow = {
  id: string;
  title: string;
  project: string;
  projectName: string;
  agent: Agent;
  stand: "waiting" | "dialog" | "starting" | "ended" | "away" | "unheard" | "typed" | "failed" | "sent" | "closed" | "past";
  answered: boolean;
  questions: number;
  at: number;
};
export type CanvasOption = { id: string; label: string; anchor?: string };
export type CanvasPick = string | string[] | boolean | number;
export type CanvasQuestion = {
  id: string;
  type: "single" | "yesno" | "multi" | "number" | "text";
  title?: string;
  question: string;
  options?: CanvasOption[];
  recommended?: CanvasPick;
  unit?: string;
  min?: number;
  max?: number;
};
/** `canvas.get`: `page` is the word its bytes are read by, on this connection alone. */
export type CanvasReply = { canvas: CanvasRow; questions: CanvasQuestion[]; page?: string; refusal?: "gone" | "notHtml" | "tooBig" | "unguarded" };

/** `hello`'s answer: what this phone may do, as the Mac decides it. */
export type Hello = {
  mac: string;
  level: Level;
  terminal: TerminalRight;
  shells: boolean;
  grant: { idle: number | null; max: number | null };
  lang: string;
  /** The agents a new tab may be opened with, as the Mac has them on; an older Mac doesn't say. */
  agents?: string[];
  /** The agents a new chat may be opened with; an older Mac doesn't say (Claude and Codex then). */
  chats?: string[];
  /** Voice typing is on for this phone (Yanıtlar or more and its switch on the Mac); an older Mac doesn't say. */
  voice?: boolean;
  /** What the Mac takes of a phone's answers: 1 is everything its own window answers (a question's
   * answers, "always", a plan's mode, a form, a terminal's every choice). A Mac before it doesn't say:
   * it takes a yes once or a no alone. */
  asks?: number;
  /** 1: the Mac takes pictures with a chat's message and into an agent's terminal; an older one doesn't say. */
  images?: number;
  /** 1: the Mac shows its canvases and wakes the phone for a new one; an older one doesn't say. */
  canvases?: number;
  /** 1: the Mac wakes the phone once a night shift is over; an older one doesn't say. */
  night?: number;
  /** 1: the Mac takes "Seen" on a finished turn (`session.seen`); an older one doesn't say. */
  seen?: number;
};

/** A dialog read off a tab's screen by the Mac (`wait.get`). */
export type ScreenDialog = {
  tab: number;
  /** The visible rows, as the Mac's model of the tab draws them. */
  rows: string[];
  /** The SHA-256 the answer must carry back. */
  print: string;
  /** Row numbers ("1", "2"…) the phone may not pick: "always allow", "don't ask again". */
  barred: number[];
  /** The number of the "Type something" row, or null. */
  free: number | null;
  /** How many choices it offers. */
  choices: number;
  /** A multiple choice: digits tick boxes, then it is submitted. */
  multi: boolean;
  /** A permission's operation shown whole, as the Mac reads it: false bars its yes. */
  seen?: boolean;
};

/** One line of a project's terminal history (`tab.history`). */
export type HistoryRow = { session: string; agent: Agent; title: string | null; at: number | null };

/** What the Rust side of the app says about the link. */
export type LinkState = {
  paired: boolean;
  mac: string | null;
  device: string | null;
  /** `off` | `locked` (the pairing's key is not held) | `unlocking` (the system's sheet is up) |
   * `connecting` | `up` | `lost` | `unsure` | `revoked` | `version` */
  status: string;
  /** The address it is up on, when up. */
  via: string | null;
  hello: Hello | null;
};

/** A board card as `board.list` and `card.get` give it. */
export type CardRow = {
  id: string;
  title: string;
  column: "next" | "work" | "review" | "done";
  agent: Agent;
  by: string | null;
  /** At most 400 characters in a list; whole in `card.get`. */
  note: string;
  images: number;
  state: string | null;
};

/** When a laps job runs, as the Mac keeps it (`When` in its `laps/types.rs`). Days are 1 (Monday) to 7; none is every day. */
export type LapWhen =
  | { kind: "daily"; at: string; days?: number[] }
  | { kind: "every"; minutes: number; from?: string | null; to?: string | null; days?: number[] }
  | { kind: "once"; at: number }
  | { kind: "refill" }
  | { kind: "cron"; expr: string }
  /** When something happens in a project: a Mac after 1.49.0. */
  | { kind: "event"; event: string };

/** A laps job as `laps.list` gives it. */
export type LapRow = {
  id: string;
  name: string;
  /** The project's key, for acting on it; show `projectName`. */
  project: string | null;
  projectName: string | null;
  kind: "agent" | "scriptAgent" | "script";
  agent: Agent;
  when: LapWhen;
  paused: boolean;
  held: boolean;
  off: boolean;
  running: boolean;
  last: { at: number; result: LapResult | null; unread: boolean } | null;
  next: number | null;
};

/** How a laps run ended. */
export type LapResult = "ok" | "failed" | "skipped" | "silent" | "cut";

/** One act of a card Delta proposes (`delta.get`): its words, and what Pitwall reads it would run. */
export type DeltaAct = { n: number; text: string; tool: string; project: string | null; detail: string };
