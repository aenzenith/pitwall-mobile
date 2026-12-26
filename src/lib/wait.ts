// What waits on the user: a permission or a question (its dialog read off the tab's screen by the
// Mac, answered by the keys picked, with the dialog's fingerprint) or a finished turn (its last words,
// a reply). Nothing here is kept: the dialog lives in the memory of the page that shows it (the
// Overview's card or the wait's own page) until it closes.
import { computed, onBeforeUnmount, ref, watch, type Ref } from "vue";
import type { Agent } from "@pw/lib/types";
import { readScreenAsk, type ScreenAsk, type ScreenRow } from "@pw/lib/screenAsk";
import { ago } from "./format";
import { t } from "./i18n";
import { canAnswer, lastErr, macTakesAll, markSeen, now, probe, sign, toast, view } from "./store";
import { useDraft } from "./draft";
import { openCards, type ChatCard, type OpenCard } from "./term";
import type { ScreenDialog, WaitRow } from "./types";
import { joined, useVoice } from "./voice";

export type Got = { handle: string; kind: "permission" | "question" | "finished" | "blocked"; agent: Agent; project: string; projectName: string; tool: string | null; tab: number | null; dialog: ScreenDialog | null; chat?: { tab: number; pending: OpenCard[]; modes?: string[] } | null; last: string | null };

/**
 * One wait, by its session's handle (it never changes: a page or a card is made anew for another).
 * `leave` runs once an answer of the user's went; `near` (always, when left out) says whether it is
 * worth reading now: a card far down the deck asks the Mac for nothing.
 */
export function useWait(handle: string, options: { leave: () => void; near?: Ref<boolean> }) {
  const leave = options.leave;
  const near = options.near ?? ref(true);
  const got = ref<Got | null>(null);
  const gone = ref(false);
  /** The Mac didn't say what waits here (not that nothing does): it can be asked again. */
  const failed = ref(false);
  const stale = ref(false);
  const sending = ref(false);
  const picked = ref<number | null>(null);
  const words = ref("");
  const reply = useDraft(`wait:${handle}`);
  // The reply's mic: what is said goes into the box, never sent by itself.
  const voice = useVoice({ project: () => got.value?.project, put: (text) => (reply.value = joined(reply.value, text)) });

  const waiting = computed(() => (view.value?.waits ?? []).find((each) => each.handle === handle) ?? null);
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
  const chatCard = computed<ChatCard | null>(() => {
    // One the turn went on without (`non_blocking`) comes after those it waits for.
    const open = openCards(got.value?.chat?.pending);
    return open.find((each) => !each.request?.non_blocking) ?? open[0] ?? null;
  });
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
  let retry = 0;
  let misses = 0;
  onBeforeUnmount(() => {
    reading = -1;
    window.clearTimeout(away);
    window.clearTimeout(retry);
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
    window.clearTimeout(retry);
    const reply = await probe<Got>("wait.get", { handle: handle });
    if (mine !== reading) return;
    if (reply.data) {
      shown = asked;
      take(reply.data);
      misses = 0;
    } else if (reply.err === "gone") {
      gone.value = true;
      read = null;
      // The Mac's view still lists it (its next dialog isn't drawn yet): it is looked at again.
      if (waiting.value && misses++ < 3) retry = window.setTimeout(() => waiting.value && near.value && !sending.value && void load(), 1200);
    } else failed.value = true;
  }

  /** Follows the Mac's view: a wait that changed is read again, one dealt with is over. A dialog that
   * gives way to the next is gone for a moment, which is no end. */
  function follow(): void {
    window.clearTimeout(away);
    if (!near.value || !view.value || sending.value) return;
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
    () => view.value !== null && near.value,
    (there) => {
      if (!there) return;
      if (!got.value) void load();
      else follow();
    },
    { immediate: true },
  );

  /** The form's next question, once the tab has drawn it over the one of `print`. */
  async function nextOf(print: string): Promise<void> {
    const mine = ++reading;
    for (const until = Date.now() + 4000; ; ) {
      await new Promise((resolve) => setTimeout(resolve, 300));
      if (mine !== reading) return;
      const reply = await probe<Got>("wait.get", { handle: handle });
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
      const done = await sign("wait.answer", { handle: handle, tab: g.dialog.tab, keys, print: g.dialog.print }, t("wait.answerTitle", { project: g.projectName }), detail);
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
  // One the agent itself cut at its start is whole nowhere on that screen.
  const commandCut = computed(() => !!parsed.value?.command?.startsWith("…"));
  const topShown = computed(() => RULE.test(dlg.value?.rows[0] ?? ""));
  const mayAllow = computed(
    () => got.value?.kind !== "permission" || (dlg.value?.seen !== false && !commandCut.value && (commandWhole.value || (topShown.value && evidence.value.some((line) => OPERATION.test(line))))),
  );

  const detail = computed(() => (parsed.value?.command || blindLines.value[0] || "").split("\n")[0].trim().slice(0, 80));
  /** All that is to be done, for the question a tap asks. */
  const whole = computed(() => (commandAlone.value ? parsed.value?.command ?? "" : blindLines.value.join("\n")));
  /** The dialog shown: what was begun over one (a hold, a question) is never carried to the next. */
  const print = computed(() => dlg.value?.print ?? "");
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
      const done = await sign("wait.answer", { handle: handle, tab: g.chat.tab, request: open.requestId, answer: what }, title, `${g.projectName}${detail ? ` · ${detail}` : ""}`);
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
    const done = await sign("session.reply", { handle: handle, text }, t("wait.replyTitle", { project: got.value?.projectName ?? "" }), text.slice(0, 80));
    sending.value = false;
    if (done) {
      reply.value = "";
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

  return { handle, canAnswer, macTakesAll, got, gone, failed, stale, sending, picked, words, reply, voice, waiting, parsed, rows, barredRows, answerable, form, review, chatCard, multi, isFree, yes, no, tab, agent, ticked, load, answer, bodyLines, commandAlone, blindLines, mayAllow, detail, whole, print, allow, deny, stop, freeRow, freeOn, canSend, tickN, toggle, sendChoice, answerChat, extras, reviewSend, sendReply, seenIt, title, sub };
}
export type Wait = ReturnType<typeof useWait>;
