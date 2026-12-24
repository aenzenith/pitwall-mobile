// The phone's notices (Ayarlar › Bildirimler). The push service the user picked (UnifiedPush) wakes
// the phone and the Mac's wake carries nothing (`src-tauri/src/push.rs`): the phone says how many
// new events there are, and names them on the lock screen only while both ends allow it. The push
// address stays native and never comes to this page.

import { invoke } from "@tauri-apps/api/core";
import { watch } from "vue";
import { forms, lang, t } from "./i18n";

export type Distributor = { id: string; name: string };

/** Where the phone's side stands (`push_state`); `available` is false off Android. */
export type PushState = {
  available: boolean;
  distributors?: Distributor[];
  picked?: string | null;
  registered?: boolean;
  /** The address the push service gave isn't the one the Mac was last given. */
  unsent?: boolean;
  failed?: string | null;
  permission?: "granted" | "denied" | "prompt";
  /** A news key is kept: names on the lock screen are on here. */
  names?: boolean;
};

export const pushState = () => invoke<PushState>("push_state");
/** Asks the system to let notifications show (Android 13 on), registers with `distributor` and
 *  gives the Mac the address in one signed `push.set`. */
export const pushOn = (distributor: string, events: string[], subtitle: string) => invoke<void>("push_on", { distributor, events, subtitle });
/** Gives the Mac the address again, with `events` (signed). */
export const pushSend = (events: string[], subtitle: string) => invoke<void>("push_send", { events, subtitle });
/** Unregisters here, then tells the Mac (signed). */
export const pushOff = (subtitle: string) => invoke<void>("push_off", { subtitle });
/** Makes or drops the news key and gives the Mac its half (signed `news.set`). */
export const pushNames = (on: boolean, subtitle: string) => invoke<void>("push_names", { on, subtitle });

/** The Mac's boxes (`relay::is_box`) as the card's rows put them together. */
export const GROUPS = [
  { key: "asks", boxes: ["asked", "permission"] },
  { key: "canvas", boxes: ["canvas"] },
  { key: "finished", boxes: ["finished", "card"] },
  { key: "failed", boxes: ["crashed", "lapFailed"] },
  { key: "code", boxes: ["code"] },
  { key: "lapDone", boxes: ["lapDone"] },
  { key: "fuel", boxes: ["fuel"] },
  { key: "mail", boxes: ["mail"] },
  { key: "night", boxes: ["night"] },
] as const;

/** What a phone turning notices on is woken for until the user picks otherwise. */
export const DEFAULT_EVENTS = ["asked", "permission", "canvas", "finished", "card", "crashed", "lapFailed", "code"];

/** The events the Mac names on the news line (`relay::offer`), each with its sentence. */
const EVENTS = [
  "claude-asking",
  "claude-permission",
  "claude-finished",
  "codex-asking",
  "codex-permission",
  "codex-finished",
  "antigravity-asking",
  "antigravity-permission",
  "antigravity-finished",
  "server-crashed",
  "fuel-high",
  "codex-fuel-high",
  "antigravity-fuel-high",
  "card-review",
  "canvas-ready",
  "lap-done",
  "lap-failed",
  "ci-failed",
  "ci-green",
  "review-asked",
  "pr-done",
  "mail-new",
  "night-done",
] as const;

function words(): Record<string, unknown> {
  return {
    lang: lang.value,
    count: forms("notify.count"),
    wakes: forms("notify.wakes"),
    open: t("notify.open"),
    channel: t("notify.channel"),
    events: Object.fromEntries(EVENTS.map((event) => [event, t(`notify.event.${event}`)])),
  };
}

/** Keeps the native side's notification words in the language spoken here, for the wakes that
 *  come while the app is closed. */
export function followWords(): void {
  watch(
    () => JSON.stringify(words()),
    (text) => void invoke("push_strings", { strings: JSON.parse(text) }).catch(() => undefined),
    { immediate: true },
  );
}
