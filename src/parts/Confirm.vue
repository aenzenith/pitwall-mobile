<script setup lang="ts">
// The confirmation sheet before something with weight: what will happen, what the Mac does about it,
// and one button that sends the act, signed with the key the app's own lock opened. Words that don't
// fit are read to their end before that button takes a tap.
import { onBeforeUnmount, onMounted, ref } from "vue";
import Icon from "@pw/components/Icon.vue";
import { t } from "../lib/i18n";
import Sheet from "./Sheet.vue";
defineProps<{ title: string; body: string; button: string; tone?: "bad" | "claude" | "codex" | "antigravity" | "run"; busy?: boolean }>();
defineEmits<{ (e: "ok"): void; (e: "close"): void }>();

const said = ref<HTMLElement | null>(null);
const read = ref(false);
function look(): void {
  const el = said.value;
  if (el && el.scrollTop + el.clientHeight >= el.scrollHeight - 6) read.value = true;
}
// A sheet pulled taller may show it all with no scroll.
const sized = new ResizeObserver(look);
onMounted(() => said.value && sized.observe(said.value));
onBeforeUnmount(() => sized.disconnect());
</script>
<template>
  <Sheet @close="$emit('close')">
    <p class="h2">{{ title }}</p>
    <p ref="said" class="p said" :class="{ more: !read }" :tabindex="read ? undefined : 0" @scroll.passive="look">{{ body }}</p>
    <div class="enc faint-t" style="color:var(--faint)"><Icon name="info" :size="14" /><span>{{ read ? t("confirm.trace") : t("confirm.more") }}</span></div>
    <button type="button" class="big wide" data-h="btn" data-primary :data-tone="tone ?? 'bad'" data-cut="6" :disabled="busy || !read" @click="$emit('ok')"><Icon name="shield" :size="17" />{{ button }}</button>
    <button type="button" class="big wide" data-h="btn" data-cut="6" @click="$emit('close')">{{ t("common.cancel") }}</button>
  </Sheet>
</template>
