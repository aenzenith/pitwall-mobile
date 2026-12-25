<script setup lang="ts">
// The pictures waiting to go with a message, each with its way out; a tap shows one large.
import { ref } from "vue";
import Icon from "@pw/components/Icon.vue";
import { t } from "../lib/i18n";
import type { Picture } from "../lib/pictures";
import PictureView from "./PictureView.vue";

defineProps<{ images: Picture[] }>();
defineEmits<{ drop: [key: number] }>();

const large = ref<number | null>(null);
</script>

<template>
  <div class="pics">
    <span v-for="(each, at) in images" :key="each.key" class="pic" data-h="card" data-cut="4">
      <img :src="each.data" role="button" :aria-label="t('pic.open', { n: at + 1 })" @click="large = at" />
      <button type="button" data-h="btn" data-cut="3" :aria-label="t('pic.remove', { n: at + 1 })" @click="$emit('drop', each.key)"><Icon name="close" :size="13" /></button>
    </span>
    <slot />
    <PictureView v-if="large !== null" :images="images" :start="large" @close="large = null" />
  </div>
</template>

<style scoped>
.pics { display: flex; align-items: center; gap: 8px; flex: none; flex-wrap: wrap; }
.pic { position: relative; width: 64px; height: 64px; padding: 3px; flex: none; }
.pic img { width: 100%; height: 100%; object-fit: cover; display: block; }
.pic button { position: absolute; top: 0; right: 0; width: 28px; height: 28px; padding: 0; justify-content: center; }
</style>
