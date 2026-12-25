<script setup lang="ts">
// A picture over the whole screen: two fingers or a double tap bring it closer, one finger moves it
// then; at its own size a swipe goes to the next one and a pull down closes it, as back does.
import { computed, onBeforeUnmount, reactive, ref } from "vue";
import Icon from "@pw/components/Icon.vue";
import { t } from "../lib/i18n";
import { holdBack } from "../lib/store";
import type { Picture } from "../lib/pictures";

const props = defineProps<{ images: Picture[]; start: number }>();
const emit = defineEmits<{ close: [] }>();

const held = holdBack(() => emit("close"));
onBeforeUnmount(() => void held.then((release) => release()));

const MOST = 6;
const CLOSER = 2.5;
const at = ref(props.start);
const image = computed(() => props.images[at.value]);
const stage = ref<HTMLElement | null>(null);
const img = ref<HTMLImageElement | null>(null);
/** The picture's scale and its middle's distance from the screen's. */
const pose = reactive({ s: 1, x: 0, y: 0 });
const moving = ref(false);

type Spot = { x: number; y: number };
const fingers = new Map<number, Spot>();
/** What the gesture under way began from; read anew whenever a finger comes or goes. */
let base = { s: 1, x: 0, y: 0, mid: { x: 0, y: 0 }, apart: 0 };
let pinched = false;
let went = false;
let begun = 0;
let tapped = { at: 0, x: 0, y: 0 };

/** The fingers' middle, from the screen's middle, and how far apart they are. */
function spread(): { mid: Spot; apart: number } {
  const all = [...fingers.values()].slice(0, 2);
  const area = stage.value!.getBoundingClientRect();
  const x = all.reduce((sum, each) => sum + each.x, 0) / all.length - area.left - area.width / 2;
  const y = all.reduce((sum, each) => sum + each.y, 0) / all.length - area.top - area.height / 2;
  return { mid: { x, y }, apart: all.length > 1 ? Math.hypot(all[0].x - all[1].x, all[0].y - all[1].y) : 0 };
}
const rebase = (): void => void (base = { ...pose, ...spread() });
const clamp = (value: number, most: number): number => Math.min(most, Math.max(-most, value));

/** Where the picture may stand: its edges never come inside the screen's while it is larger. */
function keep(): void {
  const area = stage.value;
  const el = img.value;
  if (!area || !el) return;
  pose.s = Math.min(MOST, Math.max(1, pose.s));
  pose.x = clamp(pose.x, Math.max(0, (el.offsetWidth * pose.s - area.clientWidth) / 2));
  pose.y = clamp(pose.y, Math.max(0, (el.offsetHeight * pose.s - area.clientHeight) / 2));
}
function rest(): void {
  pose.s = 1;
  pose.x = pose.y = 0;
}
/** Another scale, the spot under the fingers staying under them. */
function zoom(scale: number, spot: Spot, was = base): void {
  pose.s = scale;
  pose.x = spot.x - ((was.mid.x - was.x) / was.s) * scale;
  pose.y = spot.y - ((was.mid.y - was.y) / was.s) * scale;
}

function down(event: PointerEvent): void {
  if (event.button || fingers.size > 1) return;
  if (!fingers.size) {
    pinched = went = false;
    begun = event.timeStamp;
  }
  fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (fingers.size > 1) pinched = true;
  stage.value?.setPointerCapture(event.pointerId);
  moving.value = true;
  rebase();
}
function move(event: PointerEvent): void {
  if (!fingers.has(event.pointerId)) return;
  fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  const { mid, apart } = spread();
  const dx = mid.x - base.mid.x;
  const dy = mid.y - base.mid.y;
  if (Math.hypot(dx, dy) > 8) went = true;
  if (apart && base.apart) {
    zoom(Math.min(MOST, Math.max(0.7, (base.s * apart) / base.apart)), mid);
    if (pose.s > 1) keep();
  } else if (base.s > 1) {
    pose.x = base.x + dx;
    pose.y = base.y + dy;
    keep();
  } else if (went && !pinched) {
    // One way at a time: along to the next one, down to close.
    const along = Math.abs(dx) > Math.abs(dy);
    pose.x = along ? dx : 0;
    pose.y = along ? 0 : Math.max(0, dy);
  }
}
function up(event: PointerEvent): void {
  if (!fingers.delete(event.pointerId)) return;
  if (fingers.size) {
    if (pose.s <= 1) rest();
    return rebase();
  }
  moving.value = false;
  if (event.type === "pointercancel") return pose.s > 1 ? keep() : rest();
  if (!went && !pinched) return tap(event);
  if (pose.s > 1) return keep();
  const { x, y } = pose;
  rest();
  if (pinched) return;
  const quick = event.timeStamp - begun < 250;
  if (y > (quick ? 40 : 110)) emit("close");
  else if (Math.abs(x) > (quick ? 40 : 90)) step(x < 0 ? 1 : -1);
}
function tap(event: PointerEvent): void {
  const twice = event.timeStamp - tapped.at < 300 && Math.hypot(event.clientX - tapped.x, event.clientY - tapped.y) < 40;
  tapped = { at: twice ? 0 : event.timeStamp, x: event.clientX, y: event.clientY };
  if (!twice) return;
  if (pose.s > 1) return rest();
  zoom(CLOSER, base.mid);
  keep();
}
function step(by: number): void {
  if (props.images[at.value + by]) at.value += by;
}
</script>

<template>
  <Teleport to="#ov">
    <div class="pv" data-hroot="dialog" data-modal role="dialog" :aria-label="t('pic.open', { n: at + 1 })">
      <div ref="stage" class="stage" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up">
        <img v-if="image" :key="image.key" ref="img" :src="image.data" alt="" draggable="false" :class="{ moving }" :style="{ transform: `translate(${pose.x}px, ${pose.y}px) scale(${pose.s})` }" />
      </div>
      <button type="button" class="out" data-h="btn" data-cut="5" :aria-label="t('common.close')" @click="$emit('close')"><Icon name="close" :size="17" /></button>
      <span v-if="images.length > 1" class="no">{{ at + 1 }} / {{ images.length }}</span>
    </div>
  </Teleport>
</template>

<style scoped>
.pv { position: absolute; inset: 0; z-index: 6; background: #040507; }
.stage { position: absolute; inset: 0; display: grid; place-items: center; overflow: hidden; touch-action: none; }
.stage img { display: block; max-width: 100vw; max-height: 100vh; will-change: transform; transition: transform 0.2s cubic-bezier(0.2, 0.8, 0.2, 1); user-select: none; }
.stage img.moving { transition: none; }
.out { position: absolute; top: calc(max(env(safe-area-inset-top, 0px), 8px) + 8px); right: 12px; width: 44px; height: 44px; padding: 0; justify-content: center; background: rgba(4, 5, 7, 0.72) !important; color: var(--strong); }
.no { position: absolute; left: 50%; transform: translateX(-50%); bottom: calc(20px + var(--safe-b)); padding: 4px 10px; background: rgba(4, 5, 7, 0.72); font-size: calc(var(--fs) * 13px); color: var(--soft); font-variant-numeric: tabular-nums; pointer-events: none; }
@media (prefers-reduced-motion: reduce) { .stage img { transition: none; } }
</style>
