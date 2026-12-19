// The page's one way to the Mac: the Rust side of the app (`src-tauri/src/link.rs`) holds the
// Noise connection, the pairing record and the keys; the page asks it through these calls and
// hears it through `link://` events. Nothing here touches a key or a socket.

import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { LinkState } from "./types";

/** The link as it stands. */
export const linkState = () => invoke<LinkState>("link_state");

/**
 * Starts a pairing from a scanned QR: connects, runs the IKpsk2 handshake and gives the six digits
 * to compare. The Mac's yes or no comes as `link://paired` or `link://refused`.
 */
export const pair = (qr: string, name: string) => invoke<{ sas: string; mac: string }>("link_pair", { qr, name });

/** Gives up a pairing under way (the user pressed Vazgeç on the phone). */
export const pairCancel = () => invoke<void>("link_pair_cancel");

/** Connects (or reconnects) to the paired Mac; resolves with `hello`'s answer. */
export const connect = () => invoke<LinkState>("link_connect");

/** Drops the connection; it comes back with the next `connect`. */
export const disconnect = () => invoke<void>("link_disconnect");

/** A verb that needs no signature. Rejects with `{err, msg}` as the Mac answered. */
export const call = <T = unknown>(verb: string, args: Record<string, unknown> = {}) => invoke<T>("link_call", { verb, args });

/**
 * A verb that carries the act key's signature. The system's biometric prompt takes its title from
 * the native side (a fixed one per verb, in the app's language); `subtitle` is only the page's own
 * line under it (what it is about), and the act goes only once the prompt passed.
 */
export const act = <T = unknown>(verb: string, args: Record<string, unknown>, subtitle = "") =>
  invoke<T>("link_act", { verb, args, subtitle });

/** Tells the native side the language the app speaks, for its prompts. */
export const setLang = (lang: string) => invoke<void>("link_lang", { lang });

/** How long the app may stay out of sight before it locks (0, 60 or 300 seconds). */
export const setLockAfter = (seconds: number) => invoke<void>("link_lock_after", { seconds });

/** Forgets the Mac on this phone: one signed `unpair` while connected (a dismissed prompt stops it), then the record and keys go. */
export const forget = () => invoke<void>("link_forget");

/** Whether the phone has a screen lock: no level is given to one without. */
export const deviceSecure = () => invoke<boolean>("device_secure");

export type MacEvent = { ev: string; data: unknown };

/** Every event the Mac sends (`view`, `tab`, `tab-exit`, `chat`, `output`, `grant-end`…). */
export const onMac = (handler: (event: MacEvent) => void): Promise<UnlistenFn> => listen<MacEvent>("link://ev", (event) => handler(event.payload));

/** The link's state whenever it changes. */
export const onLink = (handler: (state: LinkState) => void): Promise<UnlistenFn> => listen<LinkState>("link://state", (event) => handler(event.payload));

/** The pairing's end: `{ok:true, level, terminal}` once the Mac said yes, `{ok:false}` else. */
export const onPaired = (handler: (result: { ok: boolean; level?: string; terminal?: string; reason?: string }) => void): Promise<UnlistenFn> =>
  listen<{ ok: boolean; level?: string; terminal?: string; reason?: string }>("link://paired", (event) => handler(event.payload));

/** The Mac's error as the page reads it. */
export type MacError = { err: string; msg: string };
export const isMacError = (error: unknown): error is MacError => typeof error === "object" && error !== null && "err" in error;
