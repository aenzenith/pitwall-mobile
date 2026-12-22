<script setup lang="ts">
// A box's take while it records or the Mac writes it down, and the way to the app's settings when
// the microphone was refused (the kit's card, as the box's own agent tones it).
import Spinner from "@pw/components/Spinner.vue";
import VoiceWave from "@pw/window/chat/VoiceWave.vue";
import Lock from "./Lock.vue";
import { t } from "../lib/i18n";
import type { Voice } from "../lib/voice";

const props = defineProps<{ voice: Voice; tone?: "claude" | "codex" | "antigravity" }>();
</script>

<template>
  <section v-if="props.voice.denied.value" data-h="card" data-cut="6" class="pad col" style="gap:10px;flex:none">
    <p class="p s" style="color:var(--ink)">{{ t("voice.denied") }}</p>
    <div class="row2">
      <button type="button" data-h="btn" data-cut="5" style="height:40px" @click="props.voice.closeDenied()">{{ t("common.close") }}</button>
      <button type="button" data-h="btn" data-cut="5" style="height:40px" @click="props.voice.settings()">{{ t("voice.settings") }}</button>
    </div>
  </section>
  <section v-else-if="props.voice.phase.value !== 'idle'" data-h="card" :data-tone="props.tone" data-cut="6" class="pad col" style="gap:8px;flex:none" aria-live="polite">
    <div v-if="props.voice.phase.value === 'writing'" style="display:flex;align-items:center;gap:10px;min-height:34px">
      <Spinner :size="14" />
      <span class="strong-t" style="font-weight:600;flex:1">{{ t("voice.writing") }}</span>
    </div>
    <template v-else>
      <div style="display:flex;align-items:center;gap:10px">
        <span data-h="dot" data-tone="bad" :data-pulse="props.voice.phase.value === 'listening' ? '' : undefined"></span>
        <span class="strong-t" style="font-weight:600;flex:1">{{ t("voice.listening") }} · <span class="mono">{{ props.voice.clock.value }}</span></span>
        <button type="button" data-h="btn" data-cut="5" style="height:34px" :disabled="props.voice.phase.value !== 'listening'" @click="props.voice.finish()">{{ t("voice.stop") }}</button>
      </div>
      <div style="display:flex;height:22px"><VoiceWave :levels="props.voice.levels.value" /></div>
    </template>
    <div class="enc"><Lock /><span>{{ t("voice.enc") }}</span></div>
  </section>
</template>
