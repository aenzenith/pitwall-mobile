<script setup lang="ts">
import Icon from "@pw/components/Icon.vue";
import { t } from "../lib/i18n";
import { back } from "../lib/store";
/** `to` is for a step that is no page of its own (the pairing's): what its back does instead. */
const props = defineProps<{ title: string; sub?: string; to?: () => void }>();
</script>
<template>
  <div class="top back">
    <button type="button" data-h="btn" data-quiet data-cut="4" style="width:40px;height:40px" :aria-label="t('common.back')" @click="props.to ? props.to() : back()"><Icon name="back" :size="20" /></button>
    <div class="grow"><div class="ttl" style="font-size:19px">{{ title }}</div><div v-if="sub" class="sub">{{ sub }}</div></div>
    <slot />
  </div>
</template>
