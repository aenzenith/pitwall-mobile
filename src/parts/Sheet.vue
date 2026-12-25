<script lang="ts">
/** The sheets up now: the page behind wakes with the last of them. */
const up = new Set<unknown>();
</script>
<script setup lang="ts">
// A bottom sheet: a dialog root of its own in `#ov`, the page behind dimmed. Its handle sizes it
// and, pulled down, closes it (lib/sheetDrag); a list in it that takes the room is `data-stretch`.
import { computed, onBeforeUnmount, onMounted, onUpdated, ref } from "vue";
import { useSheetDrag } from "../lib/sheetDrag";
import { holdBack } from "../lib/store";

const props = defineProps<{ top?: string }>();
const emit = defineEmits<{ (e: "close"): void }>();

// The system's back closes the sheet rather than the app: it is open while it is mounted.
const held = holdBack(() => emit("close"));
onBeforeUnmount(() => void held.then((release) => release()));

const box = ref<HTMLElement | null>(null);
// While it is up the page behind takes no key and is read by no screen reader; what had the focus has it again.
const label = ref<string>();
const from = document.activeElement as HTMLElement | null;
onMounted(() => {
  label.value = box.value?.querySelector(".h2, .ttl")?.textContent?.trim() || undefined;
  up.add(box);
  document.getElementById("app")?.toggleAttribute("inert", true);
  if (!box.value?.contains(document.activeElement)) box.value?.focus({ preventScroll: true });
});
onBeforeUnmount(() => {
  up.delete(box);
  if (up.size) return;
  document.getElementById("app")?.toggleAttribute("inert", false);
  if (from?.isConnected && !from.matches("input, textarea")) from.focus({ preventScroll: true });
});
const drag = useSheetDrag(box, () => emit("close"));
const { size, sunk, held: dragging } = drag;
const look = computed(() => ({
  top: props.top,
  "--sheet-h": size.value === null ? undefined : `${size.value}px`,
  transform: sunk.value ? `translateY(${sunk.value}px)` : undefined,
}));
// Another content in the same sheet, one with no list to give way: its own height again.
onUpdated(() => {
  if (size.value !== null && !dragging.value && !box.value?.querySelector("[data-stretch]")) size.value = null;
});
</script>
<template>
  <Teleport to="#ov">
    <div class="sheet-dim" :class="{ dragging }" :style="sunk ? { opacity: Math.max(0, 1 - sunk / 420) } : undefined" @click="$emit('close')"></div>
    <div ref="box" class="bsheet" role="dialog" aria-modal="true" tabindex="-1" :aria-label="label" :class="{ sized: size !== null, dragging }" data-hroot="dialog" data-modal data-h="pane" data-cut="10" :style="look">
      <div class="grabzone" @pointerdown="drag.down" @pointermove="drag.move" @pointerup="drag.up" @pointercancel="drag.up"></div>
      <div class="grab"></div>
      <slot />
    </div>
  </Teleport>
</template>
