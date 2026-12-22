<script setup lang="ts">
// The confirmation sheet before something with weight: what will happen, what the Mac does about it,
// and one button that sends the act, signed with the key the app's own lock opened.
import Icon from "@pw/components/Icon.vue";
import { t } from "../lib/i18n";
import Sheet from "./Sheet.vue";
defineProps<{ title: string; body: string; button: string; tone?: "bad" | "claude" | "codex" | "antigravity" | "run"; busy?: boolean }>();
defineEmits<{ (e: "ok"): void; (e: "close"): void }>();
</script>
<template>
  <Sheet @close="$emit('close')">
    <p class="h2">{{ title }}</p>
    <p class="p">{{ body }}</p>
    <div class="enc faint-t" style="color:var(--faint)"><Icon name="info" :size="14" /><span>{{ t("confirm.trace") }}</span></div>
    <button type="button" class="big wide" data-h="btn" data-primary :data-tone="tone ?? 'bad'" data-cut="6" :disabled="busy" @click="$emit('ok')"><Icon name="shield" :size="17" />{{ button }}</button>
    <button type="button" class="big wide" data-h="btn" data-cut="6" @click="$emit('close')">{{ t("common.cancel") }}</button>
  </Sheet>
</template>
