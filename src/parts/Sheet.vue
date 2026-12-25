<script setup lang="ts">
// A bottom sheet: a dialog root of its own in `#ov`, the page behind dimmed. Its handle sizes it
// and, pulled down, closes it (lib/sheetDrag); a list in it that takes the room is `data-stretch`.
import { computed, onBeforeUnmount, onUpdated, ref } from "vue";
import { useSheetDrag } from "../lib/sheetDrag";
import { holdBack } from "../lib/store";

const props = defineProps<{ top?: string }>();
const emit = defineEmits<{ (e: "close"): void }>();

// The system's back closes the sheet rather than the app: it is open while it is mounted.
const held = holdBack(() => emit("close"));
onBeforeUnmount(() => void held.then((release) => release()));

const box = ref<HTMLElement | null>(null);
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
    <div ref="box" class="bsheet" :class="{ sized: size !== null, dragging }" data-hroot="dialog" data-modal data-h="pane" data-cut="10" :style="look">
      <div class="grabzone" @pointerdown="drag.down" @pointermove="drag.move" @pointerup="drag.up" @pointercancel="drag.up"></div>
      <div class="grab"></div>
      <slot />
    </div>
  </Teleport>
</template>
