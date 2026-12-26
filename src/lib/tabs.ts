// The dock's pages lie side by side under a finger (parts/Tabs.vue). While they move, `sliding` says
// which two are on the screen and how far the second has come: the dock's light and the road's
// words follow it. Null at rest.

import { shallowRef } from "vue";
import type { Root } from "./store";

export type Sliding = { from: Root; to: Root; f: number };
export const sliding = shallowRef<Sliding | null>(null);

/** The pages in the dock's order. Delta is reached by its button and by voice: a swipe passes it by. */
export const LINE: readonly Root[] = ["home", "projects", "board", "terminal"];
/** The pages there are to swipe between from this one: beside Delta its two neighbours on the dock. */
export const lineAt = (at: Root): Root[] => (at === "delta" ? ["home", "projects", "delta", "board", "terminal"] : [...LINE]);

/** Where a line of `count` pages stands at `pos` pages: the one on the left, and the way to the next. */
export function between(pos: number, count: number): { i: number; f: number } {
  const at = Math.max(0, Math.min(count - 1, pos));
  const near = Math.round(at);
  // A box keeps whole pixels: a page a hair off its place stands.
  if (Math.abs(at - near) < 0.004) return { i: near, f: 0 };
  return { i: Math.floor(at), f: at - Math.floor(at) };
}
/** How much of a page is off the screen, 0 to 1. */
export function away(page: Root, now: Sliding | null): number {
  if (!now) return 0;
  return now.from === page ? (now.to === page ? 0 : now.f) : now.to === page ? 1 - now.f : 1;
}
