// The app's own updates, without a store (Home's strip, Settings › App, the version screen): which
// release of the phone app is the newest, as GitHub says of its newest release (the plugin turns that
// into a manifest: version, APK, size, SHA-256), and
// the way from there to Android's installer. Every address is fixed in the native plugin
// (`plugins/pitupdate`), which downloads the APK, checks its size, SHA-256, package, version and
// signing key, and hands it to `PackageInstaller`; this side only says what to fetch and shows where
// it stands. Nothing of the user's goes with a request.

import { computed, reactive, ref } from "vue";
import { addPluginListener, Channel, checkPermissions, invoke, requestPermissions } from "@tauri-apps/api/core";
import { lang, t } from "./i18n";

export type Latest = { version: string; code: number; apk: string; size: number; sha256: string };

/** Where an update stands: `checking` GitHub, nothing newer (`current`) or a newer one `available`;
 *  then its download (`getting`), Android's one-time permission (`perm`), a checked file `ready`, the
 *  installer at work (`installing`), or a failure (`error`, its code in `error`). */
export type Phase = "idle" | "checking" | "current" | "available" | "getting" | "perm" | "ready" | "installing" | "error";

const AUTO_KEY = "pitwall.update.auto";
const CHECKED_KEY = "pitwall.update.checked";
const LATEST_KEY = "pitwall.update.latest";
const DISMISSED_KEY = "pitwall.update.dismissed";
/** A check by itself comes at most this often: as the app opens or comes back. */
const EVERY_MS = 6 * 60 * 60 * 1000;

/** A test build's own manifest (`VITE_PW_UPDATE_TEST`, never set for a release: `android-release.sh`
 *  refuses a page that carries one), read instead of GitHub's. */
const TEST_MANIFEST: string | undefined = import.meta.env.VITE_PW_UPDATE_TEST;

function parse(text: string): Latest | null {
  try {
    const raw = JSON.parse(text) as Record<string, unknown>;
    const { version, code, apk, size, sha256 } = raw;
    if (typeof version !== "string" || !/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(version)) return null;
    if (typeof code !== "number" || !Number.isSafeInteger(code) || code <= 0) return null;
    if (typeof apk !== "string" || apk !== `Pitwall-${version}-arm64.apk`) return null;
    if (typeof size !== "number" || !Number.isSafeInteger(size) || size <= 0) return null;
    if (typeof sha256 !== "string" || !/^[0-9a-f]{64}$/i.test(sha256)) return null;
    return { version, code, apk, size, sha256: sha256.toLowerCase() };
  } catch {
    return null;
  }
}

/** The plugin's fixed code for a refusal (`network`, `hash`, `signer`…), however it arrives. */
function codeOf(error: unknown): string {
  if (typeof error === "string") return error;
  const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown };
  return typeof code === "string" && code ? code : typeof message === "string" && message ? message : "network";
}

function kept(): Latest | null {
  const text = localStorage.getItem(LATEST_KEY);
  return text ? parse(text) : null;
}

export const update = reactive({
  installed: null as { name: string; code: number } | null,
  latest: kept(),
  phase: "idle" as Phase,
  got: 0,
  checked: Number(localStorage.getItem(CHECKED_KEY)) || 0,
  /** The last check asked for by hand found nothing (GitHub out of reach): Settings says so. */
  unreached: false,
  error: null as string | null,
  sheet: false,
});

/** Whether the app asks GitHub by itself; on until the user turns it off. */
export const auto = ref(localStorage.getItem(AUTO_KEY) !== "0");
const dismissed = ref(localStorage.getItem(DISMISSED_KEY));

/** A release newer than the app installed is known. */
export const newer = computed(() => !!update.latest && !!update.installed && update.latest.code > update.installed.code);
/** Home's strip: a newer release, unless its strip was closed. */
export const strip = computed(() => newer.value && update.latest?.version !== dismissed.value);

export function setAuto(on: boolean): void {
  auto.value = on;
  localStorage.setItem(AUTO_KEY, on ? "1" : "0");
  if (on) void check();
}

/** Closes Home's strip for this release; Settings still offers it. */
export function dismiss(): void {
  if (!update.latest) return;
  dismissed.value = update.latest.version;
  localStorage.setItem(DISMISSED_KEY, update.latest.version);
}

/** The phase a check leaves, once nothing is under way. */
const settled = (): Phase => (newer.value ? "available" : update.latest || update.checked ? "current" : "idle");
const stillChecking = (): boolean => update.phase === "checking";
const busy = () => ["checking", "getting", "perm", "ready", "installing", "error"].includes(update.phase);

let installed: Promise<void> | null = null;
function readInstalled(): Promise<void> {
  installed ??= invoke<{ name: string; code: number }>("plugin:pitupdate|installed")
    .then((info) => {
      update.installed = info;
      if (!busy()) update.phase = settled();
    })
    .catch(() => {
      installed = null;
    });
  return installed;
}

/** Asks GitHub for the newest release: by itself (as the app opens or comes back, while `auto` is on,
 *  at most every six hours) or, `force`d, at once (Settings' button, the version screen). */
export async function check(force = false): Promise<void> {
  if (busy()) return;
  if (!force && (!auto.value || Date.now() - update.checked < EVERY_MS)) return;
  update.phase = "checking";
  update.unreached = false;
  try {
    await readInstalled();
    if (!update.installed) throw new Error("installed");
    let latest: Latest | null = null;
    try {
      const text = TEST_MANIFEST ?? (await invoke<{ text: string }>("plugin:pitupdate|manifest")).text;
      latest = parse(text);
      if (!latest) throw new Error("manifest");
    } catch (error) {
      // A release without a manifest (one from before the app could update itself) has nothing newer.
      if (codeOf(error) !== "notFound") throw error;
    }
    // Update was pressed meanwhile: what it fetches stays the release it was pressed for.
    if (stillChecking()) {
      update.latest = latest;
      if (latest) localStorage.setItem(LATEST_KEY, JSON.stringify(latest));
      else localStorage.removeItem(LATEST_KEY);
    }
    update.checked = Date.now();
    localStorage.setItem(CHECKED_KEY, String(update.checked));
  } catch {
    if (force) update.unreached = true;
  }
  if (stillChecking()) update.phase = settled();
}

/** Takes the update as far as it can go without the user: its download, checked, then Android's
 *  permission or the file ready to install. The sheet shows where it stands. */
export async function start(): Promise<void> {
  update.sheet = true;
  const latest = update.latest;
  if (!latest || !newer.value) return;
  if (update.phase === "getting" || update.phase === "installing") return;
  if (update.phase === "ready" || update.phase === "perm") return void (await afterGot());
  update.phase = "getting";
  update.error = null;
  update.got = 0;
  void askNotices();
  const channel = new Channel<{ got: number; size: number }>((frame) => {
    update.got = frame.got;
  });
  try {
    await invoke("plugin:pitupdate|download", { ...latest, channel });
  } catch (error) {
    const code = codeOf(error);
    if (code === "cancelled") {
      update.phase = settled();
      return;
    }
    if (code === "older") {
      installed = null;
      await readInstalled();
      update.sheet = false;
      update.phase = settled();
      return;
    }
    update.error = code;
    update.phase = "error";
    return;
  }
  update.got = latest.size;
  await afterGot();
}

/** The notice that says the update is in needs Android's leave to post (Android 13 on): asked as the
 *  download starts, only while it was never asked; a no is kept, and the update goes on without it. */
async function askNotices(): Promise<void> {
  try {
    const state = await checkPermissions<{ notifications?: string }>("pitupdate");
    if (state?.notifications === "prompt") await requestPermissions("pitupdate");
  } catch {
    // Nothing to ask on this phone; the update needs none of it.
  }
}

async function afterGot(): Promise<void> {
  const allowed = await invoke<{ ok: boolean }>("plugin:pitupdate|can_install").then((reply) => reply.ok, () => false);
  // Only where the answer was asked from: an Install pressed meanwhile keeps its own state.
  if (update.phase === "getting" || update.phase === "ready" || update.phase === "perm") {
    update.phase = allowed ? "ready" : "perm";
  }
}

/** Stops a download under way; the file goes with it. */
export function cancel(): void {
  update.sheet = false;
  void invoke("plugin:pitupdate|cancel").catch(() => undefined);
}

/** Android's page for letting Pitwall install apps; the app looks again as it comes back. */
export function openPermission(): void {
  void invoke("plugin:pitupdate|open_install_settings").catch(() => {
    update.error = "installer";
    update.phase = "error";
  });
}

/** Hands the checked file to Android. Pitwall's own Install counts as the user's yes: on Android 12
 *  and later the system's second dialog is left out where it allows that (`quiet`), else it asks.
 *  The words of the notice that says it is done go with it, written as the app speaks now. */
export async function install(): Promise<void> {
  if (update.phase !== "ready" || !update.latest) return;
  update.phase = "installing";
  update.error = null;
  listen();
  try {
    await invoke("plugin:pitupdate|install", {
      quiet: true,
      title: t("update.doneTitle"),
      body: t("update.doneBody", { version: update.latest.version }),
      channel: t("update.channel"),
    });
  } catch (error) {
    const code = codeOf(error);
    if (code === "noFile") {
      // The file went (the system cleared the cache): it is fetched again.
      update.phase = "available";
      return void (await start());
    }
    update.error = code === "network" ? "installer" : code;
    update.phase = "error";
  }
}

/** Closes the sheet; a file ready or waiting for the permission stays for the next Update. */
export function close(): void {
  update.sheet = false;
  if (update.phase === "error") {
    update.error = null;
    update.phase = settled();
  }
}

let listening: Promise<unknown> | null = null;
function listen(): void {
  listening ??= addPluginListener<{ status: string; code: number }>("pitupdate", "install", (event) => {
    if (update.phase !== "installing") return;
    // `waiting`: Android's dialog went without an answer; Install asks again.
    if (event.status === "cancelled" || event.status === "waiting") update.phase = "ready";
    else if (event.status === "failed") {
      update.error = "installer";
      update.phase = "error";
    }
    // `confirm`: Android's own dialog is up. `done`: this process ends with the update.
  }).catch(() => {
    listening = null;
  });
}

// A test build lets the emulator's devtools drive the update as the sheet would, the pairing aside;
// a release has no test manifest, so this is never in it.
if (TEST_MANIFEST) Object.assign(window, { __pwUpdate: { update, check, start, install, openPermission } });

/** Starts the checks: once as the app opens, then each time it comes back (and, while Android's
 *  permission page was open, looks whether it was given). */
export function followUpdates(): void {
  void readInstalled().then(() => check());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    if (update.phase === "perm") void afterGot();
    else void check();
  });
}

/** A number of megabytes in the language spoken now ("9,8"). */
export function mb(bytes: number): string {
  const n = bytes / (1024 * 1024);
  return new Intl.NumberFormat(lang.value, { maximumFractionDigits: n < 10 ? 1 : 0 }).format(n);
}

/** The size of the download, in the language spoken now ("16 MB"). */
export const megabytes = (bytes: number): string => t("update.mb", { size: mb(bytes) });

/** The phases the update's sheet shows. */
export const sheetUp = computed(() => update.sheet && ["getting", "perm", "ready", "installing", "error"].includes(update.phase));
