// The pictures the user puts into a chat's message or an agent's terminal: picked in the system's
// own picker, scaled here, held in this page's memory until they are sent, never written down.
//
// The picker is another app over this one, so the app goes out of sight: the write grant ends and,
// as Settings says, the app locks and its pages go. What was picked outlives that per tab, with the
// words typed so far, and the tab asks for its grant again as it comes back.

import { nextTick, onBeforeUnmount, reactive, watch } from "vue";

import { canWrite, hello, link, toast } from "./store";
import { t } from "./i18n";
import type { TabRow } from "./types";

export type Picture = { key: number; data: string };
type Tray = {
  /** The project and kind of the tab it is for: the Mac's tab numbers begin again with each start
   * of Pitwall, so the same number may be another tab after the line comes back. */
  whose: string | null;
  images: Picture[];
  /** The picker is up, or what it gave is still being read. */
  picking: boolean;
  /** Pictures came: the grant the picker ended is asked for again. */
  reopen: boolean;
  /** What was typed when the page went with the lock. */
  text: string;
};

/** Pictures one message takes (the Mac's own bound). */
export const PICTURES_MAX = 4;
/** The longer side, in pixels: what an agent sees of a picture is no larger. */
const EDGE = 2000;
/** One picture's `data:` URL at most, so that four go in one message of the line. */
const DATA_MAX = 1_400_000;

const trays = reactive(new Map<number, Tray>());
let counter = 0;

// Another pairing, or none: nothing picked for the old one stays.
watch(() => link.value.paired, (paired) => !paired && trays.clear());

/** Scaled and written as a JPEG, which also leaves out what a photo says of itself (its place, its
 * camera); null for a file that is no picture this phone reads. */
async function scaled(file: File): Promise<string | null> {
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    let edge = Math.min(EDGE, Math.max(bitmap.width, bitmap.height));
    let quality = 0.88;
    // Written lower, then smaller, until it is light enough.
    for (let tries = 0; tries < 12; tries++) {
      const ratio = edge / Math.max(bitmap.width, bitmap.height);
      canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
      canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
      const paint = canvas.getContext("2d");
      if (!paint) return null;
      paint.fillStyle = "#fff";
      paint.fillRect(0, 0, canvas.width, canvas.height);
      paint.imageSmoothingQuality = "high";
      paint.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.length <= DATA_MAX) return data;
      if (quality > 0.6) quality -= 0.14;
      else edge = Math.round(edge * 0.75);
    }
    return null;
  } catch {
    return null;
  } finally {
    bitmap?.close();
  }
}

export function usePictures(
  id: number,
  page: {
    /** The tab as the Mac tells it, null until it does. */
    tab: () => TabRow | null;
    grant: { on: { value: boolean }; open: () => Promise<boolean> };
    /** Whether the tab is read and watched: the Mac opens no grant before. */
    ready: () => boolean;
    /** What is typed, kept over a lock. */
    text?: { value: string };
    /** Pictures came and the grant is open. */
    landed?: () => void;
  },
) {
  if (!trays.has(id)) trays.set(id, { whose: null, images: [], picking: false, reopen: false, text: "" });
  const tray = trays.get(id)!;
  watch(
    () => {
      const tab = page.tab();
      return tab && `${tab.project}\n${tab.kind}`;
    },
    (now) => {
      if (!now) return;
      if (tray.whose && tray.whose !== now) Object.assign(tray, { images: [], reopen: false, text: "" });
      tray.whose = now;
    },
    { immediate: true },
  );
  let gone = false;
  let resuming = false;
  if (page.text) {
    if (tray.text) page.text.value = tray.text;
    tray.text = "";
  }

  function pick(): void {
    const whose = tray.whose;
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.multiple = true;
    input.style.display = "none";
    // In the document until it answers: one let go of may never say what was picked.
    document.body.append(input);
    input.addEventListener("cancel", () => {
      input.remove();
      tray.picking = false;
    });
    input.addEventListener("change", async () => {
      const files = [...(input.files ?? [])];
      input.remove();
      const room = PICTURES_MAX - tray.images.length;
      if (files.length > room) toast(t("pic.most", { n: PICTURES_MAX }), "warn");
      let unread = false;
      for (const file of files.slice(0, room)) {
        const data = await scaled(file);
        if (tray.whose !== whose) break;
        if (data) tray.images.push({ key: ++counter, data });
        else unread = true;
      }
      if (unread) toast(t("pic.unread"), "warn");
      tray.picking = false;
      tray.reopen = tray.images.length > 0;
      // The page may be another by now: the tab's own, if it is up, hears of it by the tray.
    });
    tray.picking = true;
    input.click();
  }

  /** The grant again after the picker, once: a no leaves the tab's own button. */
  async function resume(): Promise<void> {
    if (!tray.reopen || resuming) return;
    resuming = true;
    // The lock the picker brought is heard a moment after the return.
    await new Promise((done) => window.setTimeout(done, 400));
    resuming = false;
    if (gone || !tray.reopen || !page.ready() || link.value.status !== "up" || document.visibilityState === "hidden") return;
    const open = canWrite.value && (page.grant.on.value || (await page.grant.open()));
    if (gone || link.value.status !== "up") return;
    tray.reopen = false;
    if (open) void nextTick(() => page.landed?.());
  }
  watch(() => tray.reopen, (now) => now && void resume());
  const seen = () => document.visibilityState === "visible" && void resume();
  document.addEventListener("visibilitychange", seen);

  onBeforeUnmount(() => {
    gone = true;
    document.removeEventListener("visibilitychange", seen);
    // Left by the user: nothing stays. Gone with the lock or the line: kept for the return.
    if (link.value.status === "up" || !(tray.images.length || tray.picking)) trays.delete(id);
    else if (page.text) tray.text = page.text.value;
  });

  return {
    tray,
    pick,
    resume,
    /** Whether the Mac takes pictures (one before this word doesn't). */
    can: () => (hello.value?.images ?? 0) >= 1,
    drop: (key: number) => {
      tray.images = tray.images.filter((each) => each.key !== key);
    },
  };
}
