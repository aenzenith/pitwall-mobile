// What was typed into a box and not sent, so that a look at another page, or a lock, loses nothing: in
// this app's memory alone, gone with the pairing and when the app closes. One box a key for as long as
// the app runs: what a page empties once its words went is empty on the way back too, though the page
// was left meanwhile.

import { ref, watch, type Ref } from "vue";
import { link } from "./store";

const kept = new Map<string, Ref<string>>();
watch(
  () => link.value.paired,
  (paired) => {
    if (paired) return;
    for (const text of kept.values()) text.value = "";
    kept.clear();
  },
);

export function useDraft(key: string): Ref<string> {
  // Old boxes that hold nothing go once there are many.
  if (kept.size > 80) for (const [each, text] of [...kept].slice(0, 40)) if (each !== key && !text.value) kept.delete(each);
  let text = kept.get(key);
  if (!text) kept.set(key, (text = ref("")));
  return text;
}
