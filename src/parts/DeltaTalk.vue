<script setup lang="ts">
// The dock's radio: Delta's button held listens on any page, and once it is let go what was said goes
// to Delta. It lives beside the dock, not in it: a page without the dock may be opened while the Mac
// still writes the words down, and they are sent all the same.
import { onBeforeUnmount } from "vue";
import VoiceWave from "@pw/window/chat/VoiceWave.vue";
import VoiceTake from "./VoiceTake.vue";
import { held, radio, send, watching } from "../lib/delta";
import { t } from "../lib/i18n";
import { current, goRoot } from "../lib/store";
import { useVoice } from "../lib/voice";

const voice = useVoice({
  project: () => null,
  put: (said) => {
    void send(said);
    // The page opened meanwhile is the user's: Delta comes up only over the dock's own.
    if (!watching.value && !current.value) goRoot("delta");
  },
});
radio.value = voice;
onBeforeUnmount(() => {
  radio.value = null;
  held.value = false;
});
</script>

<template>
  <Teleport to="#ov">
    <div v-if="held && voice.phase.value === 'listening'" class="talk" data-hroot="menu" data-h="pane" data-cut="14 5 14 5" role="status">
      <div class="wv"><VoiceWave :levels="voice.levels.value" /></div>
      <p>{{ t("night.listening") }}</p>
    </div>
    <div v-else-if="voice.denied.value || voice.phase.value === 'writing' || (!held && voice.phase.value !== 'idle')" class="talkbox" data-hroot="menu"><VoiceTake :voice="voice" tone="claude" /></div>
  </Teleport>
</template>
