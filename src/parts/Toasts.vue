<script setup lang="ts">
import { toasts } from "../lib/store";
</script>
<template>
  <Teleport to="#ov">
    <div v-for="item in toasts" :key="item.id" class="toast" role="status" data-hroot="menu" data-h="pane" data-cut="6">
      <span data-h="dot" :data-tone="item.tone"></span>
      <span class="tx">{{ item.text }}<template v-if="item.hint"><br /><span class="hint">{{ item.hint }}</span></template></span>
    </div>
  </Teleport>
</template>
