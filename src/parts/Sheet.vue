<script setup lang="ts">
// A bottom sheet: a dialog root of its own in `#ov`, the page behind dimmed.
import { onBeforeUnmount } from "vue";
import { holdBack } from "../lib/store";

defineProps<{ top?: string }>();
const emit = defineEmits<{ (e: "close"): void }>();

// The system's back closes the sheet rather than the app: it is open while it is mounted.
const held = holdBack(() => emit("close"));
onBeforeUnmount(() => void held.then((release) => release()));
</script>
<template>
  <Teleport to="#ov">
    <div class="sheet-dim" @click="$emit('close')"></div>
    <div class="bsheet" data-hroot="dialog" data-modal data-h="pane" data-cut="10" :style="top ? `top:${top}` : ''">
      <div class="grab"></div>
      <slot />
    </div>
  </Teleport>
</template>
