// The phone's one reactive store: the link's state, what the Mac shows (`view.sub`), the events
// the Mac sends, the page's route and the toasts. Everything the screens ask of the Mac goes through
// `ask` (no signature) and `sign` (the act key's biometric prompt), which turn a Mac error into a
// toast in the user's words.

import { computed, reactive, ref, shallowRef } from "vue";
import { onBackButtonPress } from "@tauri-apps/api/app";
import type { PluginListener } from "@tauri-apps/api/core";
import { act, call, connect, isMacError, linkState, onLink, onMac, onPaired, setLockAfter, type MacEvent } from "./mac";
import { followMac, t } from "./i18n";
import type { Hello, LinkState, PhoneView, WaitRow } from "./types";

export const link = ref<LinkState>({ paired: false, mac: null, device: null, status: "off", via: null, hello: null });
export const view = shallowRef<PhoneView | null>(null);
export const ready = ref(false);

export const hello = computed<Hello | null>(() => link.value.hello);
export const level = computed(() => hello.value?.level ?? "watch");
export const terminalRight = computed(() => hello.value?.terminal ?? "off");
export const canAnswer = computed(() => level.value === "answer" || level.value === "manage");
export const canManage = computed(() => level.value === "manage");
export const canWrite = computed(() => terminalRight.value === "write");
/** The Mac takes every answer its own window gives (`hello.asks`); else a yes once or a no alone. */
export const macTakesAll = computed(() => (hello.value?.asks ?? 0) >= 1);
/** And a multiple choice's own words apart from the choices picked. */
export const macTakesNotes = computed(() => (hello.value?.asks ?? 0) >= 2);

/* ---------- events ---------- */

const listeners = new Map<string, Set<(data: any) => void>>();

/** Hears one kind of event the Mac sends (`tab`, `chat`, `output`…); the returned call stops it. */
export function onEv(ev: string, fn: (data: any) => void): () => void {
  let set = listeners.get(ev);
  if (!set) listeners.set(ev, (set = new Set()));
  set.add(fn);
  return () => set!.delete(fn);
}

// The finished turns the user said "Seen" to here: a session's handle (it means nothing off this
// pairing) and when that turn ended. The Mac hears it too (`session.seen`), but one that doesn't
// know the verb keeps the turn waiting, so the phone leaves it out by itself, over a restart as well.
const SEEN_KEY = "pitwall.seen";
const seen: Map<string, number> = (() => {
  try {
    return new Map(Object.entries(JSON.parse(localStorage.getItem(SEEN_KEY) ?? "{}")).filter((each): each is [string, number] => typeof each[1] === "number"));
  } catch {
    return new Map();
  }
})();
const keepSeen = (): void => {
  if (seen.size) localStorage.setItem(SEEN_KEY, JSON.stringify(Object.fromEntries(seen)));
  else localStorage.removeItem(SEEN_KEY);
};
const over = (wait: WaitRow): boolean => wait.kind === "finished" && wait.since <= (seen.get(wait.handle) ?? -1);

/** The Mac's view without the turns already seen here; a session's later turn waits again. */
function unseen(next: PhoneView): PhoneView {
  if (!seen.size) return next;
  const gone = new Set(next.waits.filter(over).map((wait) => wait.handle));
  // One the Mac no longer has waiting has nothing left to leave out.
  const before = seen.size;
  for (const handle of [...seen.keys()]) if (!gone.has(handle)) seen.delete(handle);
  if (seen.size !== before) keepSeen();
  if (!gone.size) return next;
  return {
    ...next,
    waits: next.waits.filter((wait) => !gone.has(wait.handle)),
    projects: next.projects.map((project) => ({
      ...project,
      sessions: project.sessions.map((session) => (gone.has(session.handle) && session.state === "finished" ? { ...session, state: "idle" as const } : session)),
    })),
  };
}

/** Takes a view unless a newer one is shown: `view.sub`'s reply and the events may cross on the way. */
function takeView(next: PhoneView): void {
  if (view.value && next.seq < view.value.seq) return;
  view.value = unseen(next);
}

/** "Seen" on a finished turn: it leaves the lists here at once, and the Mac's too when it takes that. */
export function markSeen(wait: WaitRow): void {
  if (wait.kind !== "finished") return;
  seen.set(wait.handle, wait.since);
  keepSeen();
  if (view.value) view.value = unseen(view.value);
  if (canAnswer.value && (hello.value?.seen ?? 0) >= 1) void act("session.seen", { handle: wait.handle, since: wait.since }, t("wait.seen")).catch(() => undefined);
}

function heard(event: MacEvent): void {
  if (event.ev === "view") takeView(event.data as PhoneView);
  else if (event.ev === "revoked") {
    // The Mac's own, authenticated word: the native side forgets the pairing and says so in the
    // link's state. Nothing the Mac showed stays here.
    dropView();
  }
  listeners.get(event.ev)?.forEach((fn) => fn(event.data));
}

/* ---------- the link ---------- */

let subscribed = false;
// Counts the connections: an answer to an earlier one's `view.sub` says nothing of this one.
let connection = 0;

function dropView(): void {
  connection++;
  subscribed = false;
  view.value = null;
}

const pause = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

/** Asks for the Mac's view, again and again while the link is up: without it every page is empty. */
async function subscribe(): Promise<void> {
  if (subscribed) return;
  subscribed = true;
  const mine = connection;
  for (let wait = 1000; ; wait = Math.min(wait * 2, 15000)) {
    try {
      const first = await call<PhoneView>("view.sub");
      if (mine !== connection) return;
      takeView(first);
      followMac(first.lang);
      return;
    } catch (error) {
      if (mine !== connection) return;
      if (wait === 1000) fail(error);
    }
    await pause(wait);
    if (mine !== connection) return;
  }
}

/** Counts each time the Mac's rights for this phone differ from what the last hello said (every hello is read, not the first alone). */
export const rights = ref(0);
const rightsOf = (h: Hello | null) => (h ? `${h.level}/${h.terminal}/${h.shells}` : "");

function applyState(state: LinkState): void {
  const was = link.value.status;
  if (state.hello && rightsOf(link.value.hello) !== rightsOf(state.hello) && link.value.hello) rights.value++;
  link.value = state;
  // Unpaired (forgotten here or removed by the Mac), no page of the old pairing stays behind.
  if (!state.paired && stack.length) goRoot("home");
  if (state.hello) followMac(state.hello.lang);
  if (state.status === "up") void subscribe();
  else if (was === "up") {
    // Nothing old is shown while the Mac is out of reach.
    dropView();
  }
}

/** The pairing's end, heard by the onboarding. */
export const pairResult = ref<{ ok: boolean; level?: string; terminal?: string; reason?: string } | null>(null);

// The listeners are registered once: a second boot (a re-pair) only reads the state again.
let listening: Promise<void> | null = null;
function listen(): Promise<void> {
  listening ??= (async () => {
    await onLink(applyState);
    await onMac(heard);
    await onPaired((result) => {
      pairResult.value = result;
      void linkState().then(applyState);
      // The pairing is made and saved: the daily connection starts now, not at the next launch.
      if (result.ok) void connect().then(applyState).catch(() => undefined);
    });
  })().catch((error) => {
    listening = null;
    throw error;
  });
  return listening;
}

export async function boot(): Promise<void> {
  await listen();
  try {
    await setLockAfter(lockAfter.value);
    applyState(await linkState());
    if (link.value.paired && link.value.status !== "up") void connect().then(applyState).catch(() => undefined);
  } catch (error) {
    fail(error);
  }
  ready.value = true;
}

/** Tries the link again (the "lost" screen's button). */
export function retry(): void {
  void connect().then(applyState).catch(fail);
}

/* ---------- the lock ---------- */

/** How long the app may stay out of sight before it locks: 0 (at once), 60 or 300 seconds. */
const LOCK_KEY = "pitwall.lockAfter";
const LOCK_CHOICES = [0, 60, 300] as const;
export const lockAfter = ref<number>(LOCK_CHOICES.find((each) => String(each) === localStorage.getItem(LOCK_KEY)) ?? 0);
export function pickLockAfter(seconds: number): void {
  if (!LOCK_CHOICES.includes(seconds as (typeof LOCK_CHOICES)[number])) return;
  lockAfter.value = seconds;
  localStorage.setItem(LOCK_KEY, String(seconds));
  void setLockAfter(seconds).catch(() => undefined);
}

/** Opens the lock: the system's sheet, then the connection. A dismissed sheet leaves it locked, unsaid. */
export function unlock(): void {
  void connect()
    .then(applyState)
    .catch((error) => {
      if (isMacError(error) && error.err === "busy") return;
      fail(error);
    });
}

// Coming back to a locked app brings the sheet up by itself, once per return.
let away = false;
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    away = true;
    return;
  }
  if (!away) return;
  away = false;
  // The native side hears the return first (it may lock as the app comes back).
  setTimeout(() => {
    if (link.value.paired && link.value.status === "locked") unlock();
  }, 350);
});

/* ---------- acts ---------- */

/** The code of the last error a call came back with ("cancel" for a dismissed prompt), for the page that asked. */
export const lastErr = ref<string | null>(null);

/** The Mac's error as the user reads it; "" for a biometric prompt the user dismissed. A verb's own
 * sentence (`err.<scope>.<code>`) comes before the general one (`err.<code>`). */
function words(error: unknown, scope = ""): string {
  if (isMacError(error)) {
    lastErr.value = error.err;
    // A dismissed prompt is the user's own doing: no sentence, no toast.
    if (error.err === "cancelled") {
      lastErr.value = "cancel";
      return "";
    }
    for (const key of [scope && `err.${scope}.${error.err}`, `err.${error.err}`]) {
      if (!key) continue;
      const text = t(key);
      if (text !== key) return text;
    }
    return t("err.generic");
  }
  const raw = String((error as { message?: string })?.message ?? error ?? "").toLowerCase();
  if (raw.includes("cancel")) {
    lastErr.value = "cancel";
    return "";
  }
  lastErr.value = "generic";
  return t("err.generic");
}

export function fail(error: unknown, scope = ""): void {
  const text = words(error, scope);
  if (text) toast(text, "bad");
}

/** A verb that needs no signature. Resolves null (and toasts) when the Mac refused it. */
export async function ask<T = unknown>(verb: string, args: Record<string, unknown> = {}, scope = ""): Promise<T | null> {
  lastErr.value = null;
  try {
    return await call<T>(verb, args);
  } catch (error) {
    fail(error, scope);
    return null;
  }
}

/** A verb whose refusal the page shows itself: its reply, or the error's code, with no toast. */
export async function probe<T = unknown>(verb: string, args: Record<string, unknown> = {}): Promise<{ data: T; err: null } | { data: null; err: string }> {
  try {
    return { data: await call<T>(verb, args), err: null };
  } catch (error) {
    return { data: null, err: isMacError(error) ? error.err : "generic" };
  }
}

/** Tells the Mac something is over (a tab no longer watched, a grant let go). The user asked for
 * nothing, so a refusal is unsaid; with the link down the Mac let it go by itself. */
export async function tell(verb: string, args: Record<string, unknown> = {}): Promise<void> {
  if (link.value.status !== "up") return;
  await call(verb, args).catch(() => undefined);
}

/** A signed verb: the system's biometric prompt (titled by the native side) shows `title` and `subtitle` under it; null (and a toast) when refused. */
export async function sign<T = unknown>(verb: string, args: Record<string, unknown>, title: string, subtitle = "", scope = ""): Promise<T | null> {
  lastErr.value = null;
  try {
    return await act<T>(verb, args, [title, subtitle].filter(Boolean).join(" · "));
  } catch (error) {
    fail(error, scope);
    return null;
  }
}

/* ---------- toasts ---------- */

export type Toast = { id: number; text: string; tone: "run" | "bad" | "warn"; hint?: string };
export const toasts = reactive<Toast[]>([]);
let next = 1;

export function toast(text: string, tone: Toast["tone"] = "run", hint?: string): void {
  const item: Toast = { id: next++, text, tone, hint };
  toasts.splice(0, toasts.length, item);
  window.setTimeout(() => {
    const at = toasts.findIndex((each) => each.id === item.id);
    if (at >= 0) toasts.splice(at, 1);
  }, 4200);
}

/* ---------- the route ---------- */

export type Route = { name: string; params?: Record<string, any> };
export type Root = "home" | "projects" | "terminal" | "board" | "delta";

export const root = ref<Root>("home");
export const stack = reactive<Route[]>([]);
export const current = computed<Route | null>(() => stack[stack.length - 1] ?? null);

// The system's back button walks the browser history, so each page pushed is one history entry.
// Tauri's own back handling doesn't see an entry the page pushed, so while there is one to go back
// to, the page takes the back button itself (`onBackButtonPress`); with none, it gives it back and
// the system's back leaves the app as usual.
export function go(name: string, params?: Record<string, any>): void {
  stack.push({ name, params });
  if (backHold) {
    // A page opened from a sheet takes the sheet's entry over: the sheet's own release, which
    // runs later as it unmounts, then finds nothing of its own to take out.
    backHold = null;
    history.replaceState({ depth: stack.length }, "");
  } else history.pushState({ depth: stack.length }, "");
  void syncBack();
}
/** Another page in the place of the one on top (the next tab of a project): back goes where it went. */
export function replace(name: string, params?: Record<string, any>): void {
  if (stack.length) stack.splice(stack.length - 1, 1, { name, params });
}
export function back(): void {
  if (stack.length) history.back();
}
/** Back from the page that calls this as it is set up, and from no other: an answer that comes once
 * the user is elsewhere closes nothing of theirs. */
export function leaver(): () => void {
  const mine = current.value;
  return () => {
    if (mine && current.value === mine) back();
  };
}
// A step the system's back ends without leaving its page (the camera of a scan): one history entry
// of its own, so back cancels it rather than closing the app. Resolves once the back button is ours.
let backHold: (() => void) | null = null;
// `popstate`s of entries taken out here (a release, a root switch), which pop nothing of the stack.
let skipPops = 0;
export async function holdBack(onBack: () => void): Promise<() => void> {
  const mine = () => onBack();
  // An entry being taken out is let go first: the browser would else take this new one for it.
  if (skipPops) {
    await new Promise((resolve) => {
      window.addEventListener("popstate", resolve, { once: true });
      window.setTimeout(resolve, 300);
    });
  }
  // A sheet that opens over one still up (New tab, then History) takes its entry over rather
  // than adding one: the first one's release then finds the hold gone and takes nothing out.
  if (!backHold) history.pushState({ hold: true }, "");
  backHold = mine;
  await syncBack();
  // Over without a back: its entry is taken out quietly.
  return () => {
    if (backHold !== mine) return;
    backHold = null;
    skipPops++;
    history.back();
  };
}
window.addEventListener("popstate", () => {
  if (skipPops) skipPops--;
  else if (backHold) {
    const run = backHold;
    backHold = null;
    run();
  } else if (stack.length) stack.pop();
  void syncBack();
});
export function goRoot(to: Root): void {
  const depth = stack.length;
  stack.splice(0, depth);
  root.value = to;
  if (depth) {
    // A hold over the pages (a sheet open on one) goes with them: its entry is dropped here too,
    // and its own release then finds it gone.
    const held = backHold ? 1 : 0;
    backHold = null;
    skipPops++;
    history.go(-(depth + held));
  }
  void syncBack();
}

let backListener: Promise<PluginListener | null> | null = null;
const ownsBack = (): boolean => backHold !== null || stack.length > 0;
function syncBack(): Promise<unknown> {
  if (ownsBack() && !backListener) {
    backListener = onBackButtonPress(() => {
      if (ownsBack()) history.back();
    }).catch(() => null);
  } else if (!ownsBack() && backListener) {
    const old = backListener;
    backListener = null;
    void old.then((each) => each?.unregister()).catch(() => undefined);
  }
  return backListener ?? Promise.resolve();
}

/* ---------- small lookups ---------- */

export const project = (key: string | null | undefined) => view.value?.projects.find((each) => each.key === key) ?? null;

/** The clock, ticking each second for what counts up on screen (how long a session works). */
export const now = ref(Date.now());
window.setInterval(() => (now.value = Date.now()), 1000);

/** The project the board shows (set from a project's page). */
export const boardProject = ref<string | null>(null);

/** The pairing flow is on screen (kept up through its last step, even once the link says paired). */
export const onboarding = ref(false);
