<script setup lang="ts">
import Icon from "@pw/components/Icon.vue";
import { t } from "../lib/i18n";
import { back } from "../lib/store";
/** `to` is for a step that is no page of its own (the pairing's): what its back does instead. */
const props = defineProps<{ title: string; sub?: string; to?: () => void }>();
</script>
<template>
  <div class="top back">
    <button type="button" data-h="btn" data-quiet data-cut="4" style="width:46px;height:46px" :aria-label="t('common.back')" @click="props.to ? props.to() : back()"><Icon name="back" :size="20" /></button>
    <div class="grow"><h1 class="ttl" style="font-size:calc(var(--fs)*19px)">{{ title }}</h1><div v-if="sub" class="sub">{{ sub }}</div></div>
    <slot />
  </div>
</template>
