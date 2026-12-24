// The canvases on the phone (`docs/PROTOCOL.md`, "Canvases"): which wait on the user, what was picked
// and written for each (this page's memory alone, until the Mac takes it), and the canvas's own web
// view over the page (`plugins/pitcanvas`). That view holds a page nobody read: what it says is only
// ever a board or a link pressed or how far it scrolled, each checked here, and none of it sends
// anything. What an answer is, is the desktop's (`src/canvas/desk.ts`): a change there comes here.

import { Channel, invoke } from "@tauri-apps/api/core";
import { computed, reactive, watch } from "vue";
import { link, view } from "./store";
import type { CanvasOption, CanvasPick, CanvasQuestion, CanvasRow } from "./types";

/* ---------- the list ---------- */

export const canvases = computed<CanvasRow[]>(() => view.value?.canvases ?? []);
/** It waits for nothing any more: answered, or put away. */
export const isPast = (canvas: CanvasRow): boolean => canvas.stand === "sent" || canvas.stand === "closed" || canvas.stand === "past";
/** It waits on the user: for a decision, or for the way its answer may go. */
export const waitsOnUser = (canvas: CanvasRow): boolean => canvas.stand === "waiting" || canvas.stand === "failed" || canvas.stand === "ended" || canvas.stand === "typed";
export const openCanvases = computed(() => canvases.value.filter((each) => !isPast(each)));
export const pastCanvases = computed(() => canvases.value.filter(isPast));
export const waitingCanvases = computed(() => canvases.value.filter(waitsOnUser));
/** It can be decided now. One that was answered is changed on the computer. */
export const isOpen = (canvas: CanvasRow): boolean => !canvas.answered && (canvas.stand === "waiting" || canvas.stand === "failed" || canvas.stand === "closed");

/* ---------- the decisions ---------- */

export type Draft = {
  picks: Record<string, CanvasPick>;
  notes: Record<string, string>;
  /** The questions whose note is open. */
  noting: Record<string, boolean>;
  free: string;
  /** The question picked last, for the bar's line. */
  last: string | null;
  /** How far its page was scrolled. */
  y: number;
};

const drafts = reactive(new Map<string, Draft>());

export function draftOf(id: string): Draft {
  if (!drafts.has(id)) drafts.set(id, { picks: {}, notes: {}, noting: {}, free: "", last: null, y: 0 });
  return drafts.get(id)!;
}

// A draft goes with its canvas, and all of them with the pairing.
watch([canvases, () => link.value.paired], ([rows, paired]) => {
  if (!paired) drafts.clear();
  else if (view.value) for (const id of [...drafts.keys()]) if (!rows.some((each) => each.id === id)) drafts.delete(id);
});

/** Whether `pick` is an answer to `question` (the Mac looks at it again). */
export function answers(question: CanvasQuestion, pick: CanvasPick | undefined): boolean {
  const known = (id: unknown): boolean => question.options?.some((option) => option.id === id) ?? false;
  switch (question.type) {
    case "single":
      return known(pick);
    case "multi":
      return Array.isArray(pick) && pick.length > 0 && pick.every(known);
    case "yesno":
      return typeof pick === "boolean";
    case "number":
      return typeof pick === "number" && pick >= (question.min ?? -Infinity) && pick <= (question.max ?? Infinity);
    case "text":
      return typeof pick === "string" && pick.trim() !== "";
    default:
      return false;
  }
}

export function picked(question: CanvasQuestion, option: CanvasOption, draft: Draft): boolean {
  const pick = draft.picks[question.id];
  return Array.isArray(pick) ? pick.includes(option.id) : pick === option.id;
}

/** An option pressed, in the sheet or on the canvas: picked, or let go again. */
export function press(question: CanvasQuestion, option: CanvasOption, draft: Draft): void {
  const on = picked(question, option, draft);
  if (question.type === "multi") {
    const had = Array.isArray(draft.picks[question.id]) ? (draft.picks[question.id] as string[]) : [];
    // In the order they are listed, whatever order they were pressed in.
    const next = (question.options ?? []).map((each) => each.id).filter((id) => (id === option.id ? !on : had.includes(id)));
    if (next.length) draft.picks[question.id] = next;
    else delete draft.picks[question.id];
  } else if (on) delete draft.picks[question.id];
  else draft.picks[question.id] = option.id;
  draft.last = question.id;
}

/** What the agent would pick, for every question still open. */
export function pickRecommended(questions: CanvasQuestion[], draft: Draft): void {
  for (const question of questions) {
    if (question.recommended === undefined || answers(question, draft.picks[question.id])) continue;
    const pick = question.recommended;
    draft.picks[question.id] = Array.isArray(pick) ? [...pick] : pick;
  }
}

/** The questions as read anew: the picks that still answer one stay. */
export function keepSound(questions: CanvasQuestion[], draft: Draft): void {
  for (const key of Object.keys(draft.picks)) {
    const question = questions.find((each) => each.id === key);
    if (!question || !answers(question, draft.picks[key])) delete draft.picks[key];
  }
}

export const written = (draft: Draft): boolean => Object.keys(draft.picks).length > 0 || [draft.free, ...Object.values(draft.notes)].some((text) => text.trim() !== "");

export const decision = (draft: Draft) => ({ picks: { ...draft.picks }, notes: { ...draft.notes }, free: draft.free });

/* ---------- the canvas's own web view ---------- */

export type PageEvent =
  | { t: "drawn" }
  | { t: "ready" }
  | { t: "pick"; q: unknown; o: unknown }
  | { t: "link"; url: unknown }
  | { t: "scroll"; y: unknown }
  /** `hidden`: the app left the screen; `gone`: its file did; `died`: its page was too much for the phone. */
  | { t: "closed"; why: "hidden" | "gone" | "died" };

export type Mark = { q: string; o: string; id: string; pick: boolean; on: boolean };

export async function openPage(page: string, heard: (event: PageEvent) => void): Promise<void> {
  const onEvent = new Channel<PageEvent>();
  onEvent.onmessage = (event) => {
    if (event && typeof event === "object") heard(event);
  };
  await invoke("plugin:pitcanvas|open", { page, onEvent });
}
const quietly = (run: Promise<unknown>): void => void run.catch(() => undefined);
export const placePage = (at: { x: number; y: number; width: number; height: number; visible: boolean }): void => quietly(invoke("plugin:pitcanvas|place", at));
const say = (message: Record<string, unknown>): void => quietly(invoke("plugin:pitcanvas|say", { message: JSON.stringify(message) }));
export const markPage = (list: Mark[]): void => say({ t: "anchors", list });
export const goPage = (id: string): void => say({ t: "go", id, still: matchMedia("(prefers-reduced-motion: reduce)").matches });
export const scrollPage = (y: number): void => say({ t: "scroll", y });
export const closePage = (): void => quietly(invoke("plugin:pitcanvas|close"));
export const openLink = (url: string): Promise<void> => invoke("plugin:pitcanvas|link", { url });
