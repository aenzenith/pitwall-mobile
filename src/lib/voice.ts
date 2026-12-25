// Voice typing (`docs/PROTOCOL.md`, "Voice typing"): the phone's own microphone records through the
// native `pitvoice` plugin, its sound goes to the Mac in pieces over the encrypted line, the Mac's
// whisper writes it down and the text comes back into a box, which is never sent by itself. Nothing
// of the sound is kept here: a piece is dropped once it went. One take at a time in the whole app.

import { Channel, checkPermissions, invoke, requestPermissions } from "@tauri-apps/api/core";
import { openAppSettings } from "@tauri-apps/plugin-barcode-scanner";
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { call, isMacError } from "./mac";
import { lang, t } from "./i18n";
import { canAnswer, fail, hello, link, toast } from "./store";

/** The phone may type by voice now: Yanıtlar or more and the Mac's switch for it on (a Mac that
 * doesn't say is read as no). */
export const voiceOn = computed(() => canAnswer.value && hello.value?.voice === true);

/** A piece of about half a second (16 kHz, 16-bit): the Mac takes 64 KiB at most. */
const PIECE_BYTES = 16000;
/** A tap ends by itself after this much quiet following speech, or this long with none. */
const QUIET_ENDS = 2000;
const NOTHING_ENDS = 15000;
/** The Mac writes two minutes at most. */
const LONGEST = 120000;
/** A press this long is a hold: letting go ends the take. */
const HOLD_MS = 300;
/** The levels the meter keeps. */
const LEVELS = 96;

export type VoicePhase = "idle" | "starting" | "listening" | "writing";
type Frame = { pcm?: string; level?: number; end?: string };

type Take = {
  id: string | null;
  seq: number;
  pending: Uint8Array[];
  pendingBytes: number;
  /** The pieces' line: each goes once the one before it was taken; false once one was refused. */
  chain: Promise<boolean>;
  /** Cancelled or dropped: nothing more of it goes anywhere. */
  over: boolean;
  finishing: boolean;
  /** The microphone is open (the native side was started). */
  open: boolean;
  /** Its end was asked for before the microphone opened (a hold let go early). */
  stopSoon: boolean;
  /** A tap: it ends by itself on quiet. */
  byItself: boolean;
  /** The system's permission sheet showed for it: a press across it is a tap. */
  prompted: boolean;
  /** The sheet is up now: it hides the page, and that is no reason to drop the take. */
  asking: boolean;
  /** The Mac said the two minutes are full. */
  full: boolean;
  told: boolean;
  started: number;
  heard: number;
  floor: number | null;
  spoke: number;
  quiet: number;
  waited: number;
  micEnded: Promise<void>;
  endMic: () => void;
};

let active: { take: Take; drop: () => void } | null = null;

function newTake(): Take {
  let endMic = () => undefined as void;
  const micEnded = new Promise<void>((resolve) => (endMic = resolve));
  return { id: null, seq: 0, pending: [], pendingBytes: 0, chain: Promise.resolve(true), over: false, finishing: false, open: false, stopSoon: false, byItself: false, prompted: false, asking: false, full: false, told: false, started: 0, heard: 0, floor: null, spoke: 0, quiet: 0, waited: 0, micEnded, endMic };
}

const unb64 = (text: string): Uint8Array => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
function b64(bytes: Uint8Array): string {
  let text = "";
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(text);
}

/** The meter's level of a frame's RMS (as the Mac's own meter reads it). */
const meter = (rms: number): number => Math.min(1, Math.max(0, (20 * Math.log10(rms + 1e-7) + 60) / 50));

const stopMic = () => invoke("plugin:pitvoice|stop").catch(() => undefined);

/**
 * A box's voice: `put` gets the text the Mac wrote down, `project` names the project whose folder
 * name whisper is given. Its take ends with the page (unmounted, the app in the background, the
 * line down).
 */
export function useVoice(target: { project: () => string | null | undefined; put: (text: string) => void }) {
  const phase = ref<VoicePhase>("idle");
  const levels = ref<number[]>([]);
  const elapsed = ref(0);
  const denied = ref(false);
  let take: Take | null = null;
  let pressedAt = 0;
  let timer: number | undefined;

  const clock = computed(() => {
    const seconds = Math.floor(elapsed.value / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  });

  function settle(of: Take): void {
    if (take !== of) return;
    take = null;
    if (active?.take === of) active = null;
    window.clearInterval(timer);
    phase.value = "idle";
    levels.value = [];
    elapsed.value = 0;
  }

  /** Lets the take go: the microphone closes and the Mac drops what it held of it. */
  function drop(of: Take): void {
    if (of.over) return;
    of.over = true;
    if (of.open) void stopMic();
    if (of.id && !of.finishing) void call("voice.end", { take: of.id, drop: true }).catch(() => undefined);
    settle(of);
  }

  /** One telling of what went wrong a take, never one a piece. */
  function tell(of: Take, error: unknown): void {
    if (of.told || of.over) return;
    of.told = true;
    fail(error, "voice");
  }

  async function start(): Promise<void> {
    if (active) active.drop();
    const of = newTake();
    take = of;
    active = { take: of, drop: () => drop(of) };
    denied.value = false;
    phase.value = "starting";
    // The microphone is asked for the first time it is needed; refused, the box says where to allow it.
    let state = await checkPermissions<{ microphone?: string }>("pitvoice").then((r) => r?.microphone).catch(() => "denied");
    if (state !== "granted") {
      of.prompted = true;
      of.asking = true;
      state = await requestPermissions<{ microphone?: string }>("pitvoice").then((r) => r?.microphone).catch(() => "denied");
      of.asking = false;
    }
    if (of.over) return;
    if (state !== "granted") {
      denied.value = true;
      settle(of);
      return;
    }
    let begun: { take: string };
    try {
      begun = await call<{ take: string }>("voice.begin", { project: target.project() ?? undefined, lang: lang.value });
    } catch (error) {
      tell(of, error);
      settle(of);
      return;
    }
    of.id = begun.take;
    if (of.over) {
      void call("voice.end", { take: of.id, drop: true }).catch(() => undefined);
      return;
    }
    const channel = new Channel<Frame>((frame) => heard(of, frame));
    try {
      await invoke("plugin:pitvoice|start", { onFrame: channel });
    } catch (error) {
      const code = isMacError(error) ? error.err : String((error as { message?: string })?.message ?? error);
      if (code === "denied") denied.value = true;
      // The app left the screen before the microphone opened: the take goes, unsaid.
      else if (code === "paused") of.told = true;
      else if (!of.over) toast(t(code === "busy" ? "voice.mic.busy" : "voice.mic.failed"), "bad");
      of.told = true;
      drop(of);
      return;
    }
    of.open = true;
    if (of.over) {
      void stopMic();
      return;
    }
    of.started = of.heard = Date.now();
    phase.value = "listening";
    timer = window.setInterval(() => {
      if (take !== of) return;
      elapsed.value = Date.now() - of.started;
      if (elapsed.value >= LONGEST) void finish();
    }, 250);
    if (of.stopSoon) void finish();
  }

  function heard(of: Take, frame: Frame): void {
    if (frame.end !== undefined) {
      of.endMic();
      of.open = false;
      if (of.over || of.finishing) return;
      if (frame.end === "limit") void finish();
      else if (frame.end === "failed") {
        toast(t("voice.mic.failed"), "bad");
        of.told = true;
        drop(of);
      } else drop(of); // The app left the screen: the take goes unwritten.
      return;
    }
    if (of.over || !frame.pcm) return;
    const bytes = unb64(frame.pcm);
    of.pending.push(bytes);
    of.pendingBytes += bytes.length;
    const ms = (bytes.length / 2 / 16000) * 1000;
    const level = meter(frame.level ?? 0);
    levels.value = [...levels.value.slice(-(LEVELS - 1)), level];
    if (of.pendingBytes >= PIECE_BYTES) flush(of);
    if (of.byItself && !of.finishing && quietEnds(of, frame.level ?? 0, ms)) void finish();
  }

  /** As the Mac's own ear: speech is a frame three times louder than the room. */
  function quietEnds(of: Take, rms: number, ms: number): boolean {
    const floor = (of.floor ??= Math.max(rms, 1e-4));
    if (rms > Math.max(floor * 3, 0.01)) {
      of.spoke += ms;
      of.quiet = 0;
    } else {
      of.quiet += ms;
      of.floor = rms < floor ? Math.max(rms, 1e-4) : floor * 0.98 + rms * 0.02;
    }
    of.waited += ms;
    const spoke = of.spoke >= 200;
    return (spoke && of.quiet >= QUIET_ENDS) || (!spoke && of.waited >= NOTHING_ENDS);
  }

  /** What waits goes as the next piece, in its turn. */
  function flush(of: Take): void {
    if (!of.pendingBytes || !of.id) return;
    const piece = new Uint8Array(of.pendingBytes);
    let at = 0;
    for (const part of of.pending) {
      piece.set(part, at);
      at += part.length;
    }
    of.pending = [];
    of.pendingBytes = 0;
    const seq = of.seq++;
    const id = of.id;
    of.chain = of.chain.then(async (fine) => {
      if (!fine || of.over) return false;
      try {
        const reply = await call<{ full?: boolean }>("voice.chunk", { take: id, seq, pcm: b64(piece) });
        if (reply?.full && !of.full) {
          of.full = true;
          void finish();
        }
        return true;
      } catch (error) {
        if (isMacError(error) && error.err === "limit") return true;
        tell(of, error);
        drop(of);
        return false;
      }
    });
  }

  /** Bitir: the microphone closes, the last piece goes and the Mac writes the take down. */
  async function finish(): Promise<void> {
    const of = take;
    if (!of || of.over || of.finishing) return;
    if (phase.value !== "listening") {
      of.stopSoon = true;
      return;
    }
    of.finishing = true;
    window.clearInterval(timer);
    await stopMic();
    // Every frame is in once the native side said its end.
    await Promise.race([of.micEnded, new Promise((resolve) => window.setTimeout(resolve, 1500))]);
    flush(of);
    if (of.over) return;
    phase.value = "writing";
    const fine = await of.chain;
    if (!fine || of.over) {
      settle(of);
      return;
    }
    try {
      const reply = await call<{ text: string | null }>("voice.end", { take: of.id });
      if (!of.over) {
        if (reply?.text) target.put(reply.text);
        else toast(t("voice.nothing"), "warn");
        if (of.full) toast(t("voice.full"), "warn");
      }
    } catch (error) {
      tell(of, error);
    }
    of.over = true;
    settle(of);
  }

  /** The mic's press: a tap starts a take that ends on quiet, a hold one that ends when let go;
   * pressed again while it listens, it ends. */
  function press(): void {
    if (phase.value === "idle") {
      pressedAt = Date.now();
      void start();
    } else {
      pressedAt = 0;
      void finish();
    }
  }

  function release(): void {
    if (!pressedAt) return;
    const held = Date.now() - pressedAt >= HOLD_MS;
    pressedAt = 0;
    const of = take;
    if (!of) return;
    if (held && !of.prompted) void finish();
    else of.byItself = true;
  }

  /** A hold's end, however short it was (the dock's Delta): what was said goes. A take that had to ask
   * for the microphone first ends on quiet instead, since the finger was lifted for the question. */
  function letGo(cut = false): void {
    pressedAt = 0;
    // The system took the finger: only its question about the microphone is no reason to stop.
    if (cut && !take?.prompted) return cancel();
    if (take?.prompted) take.byItself = true;
    else void finish();
  }

  /** The keyboard's Enter or Space: a tap. */
  function tap(): void {
    press();
    release();
  }

  function cancel(): void {
    if (take) drop(take);
  }

  function hidden(): void {
    // The permission sheet hides the page too; leaving the app meanwhile locks it, which drops the
    // take, and the microphone never opens once the app has left (the plugin's own check).
    if (document.hidden && !take?.asking) cancel();
  }
  document.addEventListener("visibilitychange", hidden);
  const unwatch = watch(
    () => link.value.status,
    (status) => {
      if (status !== "up") cancel();
    },
  );
  onBeforeUnmount(() => {
    document.removeEventListener("visibilitychange", hidden);
    unwatch();
    cancel();
    window.clearInterval(timer);
  });

  return {
    on: voiceOn,
    phase,
    levels,
    clock,
    denied,
    press,
    release,
    letGo,
    tap,
    finish,
    cancel,
    settings: () => void openAppSettings().catch(() => undefined),
    closeDenied: () => (denied.value = false),
  };
}

export type Voice = ReturnType<typeof useVoice>;

/** The text the Mac wrote down goes after what the box holds, a space between. */
export const joined = (held: string, text: string): string => (held.trim() ? `${held.replace(/\s+$/, "")} ${text.trim()}` : text.trim());
