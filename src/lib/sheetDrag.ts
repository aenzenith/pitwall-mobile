// A sheet's handle, dragged: up and down it sizes the sheet, as far as the list in it (marked
// `data-stretch`) has rows to show or to give up; past the least height, or in a sheet with no such
// list, the whole sheet goes down with the finger, and far enough or flicked it closes.

import { ref, type Ref } from "vue";

/** What a list keeps of its height when its sheet is made small, px. */
const LIST_MIN = 110;
/** How far down a sheet lets go of the page, px, or this share of a small sheet. */
const CLOSE_AT = 110;
const CLOSE_SHARE = 0.35;
/** A flick, px a ms, and the way it has to have gone. */
const FLICK = 0.5;
const FLICK_WAY = 24;
/** A press that moved less is a tap. */
const TAP = 6;

const calm = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("calm");

export function useSheetDrag(box: Ref<HTMLElement | null>, close: () => void) {
  /** The height the user gave the sheet, px: its content's own while null. */
  const size = ref<number | null>(null);
  /** How far under its place the sheet stands, px. */
  const sunk = ref(0);
  /** A finger holds it: it follows without a transition. */
  const held = ref(false);
  /** The last press was a drag, so the click that follows it is none. */
  let dragged = false;
  let from: { id: number; y: number; height: number; least: number; lists: boolean } | null = null;
  let trail: { at: number; y: number }[] = [];

  function down(event: PointerEvent): void {
    const el = box.value;
    dragged = false;
    if (!el || from || !event.isPrimary || event.button) return;
    const height = el.offsetHeight;
    const lists = [...el.querySelectorAll<HTMLElement>("[data-stretch]")];
    const spare = lists.reduce((sum, each) => sum + each.offsetHeight, 0);
    from = { id: event.pointerId, y: event.clientY, height, least: height - Math.max(0, spare - LIST_MIN), lists: lists.length > 0 };
    trail = [{ at: event.timeStamp, y: event.clientY }];
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent): void {
    if (!from || event.pointerId !== from.id) return;
    const way = event.clientY - from.y;
    if (!dragged && Math.abs(way) < TAP) return;
    dragged = held.value = true;
    trail.push({ at: event.timeStamp, y: event.clientY });
    trail = trail.filter((each) => event.timeStamp - each.at <= 100);
    const height = from.height - way;
    if (from.lists) size.value = Math.max(from.least, height);
    sunk.value = Math.max(0, from.least - height);
  }

  function up(event: PointerEvent): void {
    if (!from || event.pointerId !== from.id) return;
    const { y, least } = from;
    from = null;
    held.value = false;
    if (!dragged) return;
    const first = trail[0];
    const way = event.clientY - y;
    const speed = event.timeStamp > first.at ? (event.clientY - first.y) / (event.timeStamp - first.at) : 0;
    const flicked = speed > FLICK && way > FLICK_WAY;
    if (event.type === "pointerup" && (flicked || sunk.value > Math.min(CLOSE_AT, least * CLOSE_SHARE))) leave();
    else sunk.value = 0;
  }

  /** The rest of the way down, then closed. */
  function leave(): void {
    const el = box.value;
    if (!el || calm()) return close();
    sunk.value = el.offsetHeight + 40;
    window.setTimeout(close, 180);
  }

  return { size, sunk, held, down, move, up, wasDrag: () => dragged };
}
