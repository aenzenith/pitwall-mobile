// How the app is made comfortable on this phone (Ayarlar › Görünüm ve kullanım): its theme, its
// text's size, whether it moves, which hand holds it and whether a permission may be given by a
// tap. The phone's own, kept in this app alone: the Mac hears nothing of it.

import { computed, ref, watch } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { KIT } from "@pw/lib/hud/kit";
import { setStill } from "./road";

export type Theme = "dark" | "light" | "system";
export type Size = "normal" | "large" | "larger";
const TIMES: Record<Size, number> = { normal: 1, large: 1.2, larger: 1.45 };

const KEY = "pitwall.comfort";
type Kept = { theme: Theme; size: Size; still: boolean; left: boolean; tap: boolean };
const kept = ((): Partial<Kept> => {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return all && typeof all === "object" ? all : {};
  } catch {
    return {};
  }
})();

export const theme = ref<Theme>(kept.theme === "light" || kept.theme === "system" ? kept.theme : "dark");
export const size = ref<Size>(kept.size && kept.size in TIMES ? kept.size : "normal");
/** Less motion, by the user's word here; the system's own word counts beside it (`calm`). */
export const still = ref(kept.still === true);
export const left = ref(kept.left === true);
/** A permission is given by one tap and then a question, instead of by holding. */
export const tap = ref(kept.tap === true);

const light = matchMedia("(prefers-color-scheme: light)");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const systemLight = ref(light.matches);
const systemStill = ref(reduced.matches);
light.addEventListener("change", () => (systemLight.value = light.matches));
reduced.addEventListener("change", () => (systemStill.value = reduced.matches));

export const day = computed(() => theme.value === "light" || (theme.value === "system" && systemLight.value));
export const calm = computed(() => still.value || systemStill.value);

/** Once, before the app mounts, and at each change after. */
export function followComfort(): void {
  const html = document.documentElement;
  watch(
    day,
    (on) => {
      html.dataset.theme = on ? "light" : "dark";
      document.querySelector('meta[name="color-scheme"]')?.setAttribute("content", on ? "light" : "dark");
      KIT.setTheme(on ? "dusk" : "night");
      // The system's own bars stand over the page: their icons are dark by day.
      void Promise.resolve().then(() => invoke("bars", { light: on })).catch(() => undefined);
    },
    { immediate: true },
  );
  watch(
    size,
    (now) => {
      html.style.setProperty("--fs", String(TIMES[now]));
      html.classList.toggle("larger", now === "larger");
    },
    { immediate: true },
  );
  watch(
    calm,
    (on) => {
      html.classList.toggle("calm", on);
      KIT.setStill(on);
      setStill(on);
    },
    { immediate: true },
  );
  watch(left, (on) => html.classList.toggle("left", on), { immediate: true });
  watch([theme, size, still, left, tap], () => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ theme: theme.value, size: size.value, still: still.value, left: left.value, tap: tap.value } satisfies Kept));
    } catch {
      /* it stays for this run */
    }
  });
}
