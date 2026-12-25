<script setup lang="ts">
import { computed } from "vue";
import { t } from "../lib/i18n";
import { link } from "../lib/store";
const props = withDefaults(defineProps<{ via?: "lan" | "tail" }>(), { via: undefined });
// The Tailscale ranges (100.64/10, fd7a:115c:a1e0::/48) are the second path; anything else is the local network.
const kind = computed(() => {
  if (props.via) return props.via;
  const via = link.value.via ?? "";
  return /^(100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|fd7a:115c:a1e0)/.test(via) ? "tail" : "lan";
});
</script>
<!-- Which path the Mac is reached by: a word and its light, no plate, since there is nothing to press. -->
<template>
  <span v-if="kind === 'lan'" class="chip run"><span data-h="dot" data-tone="run"></span>{{ t("conn.lan") }}</span>
  <span v-else class="chip warn"><span data-h="dot" data-tone="warn"></span>{{ t("conn.tail") }}</span>
</template>
