<script setup lang="ts">
// The mic of a box (the HUD kit's button): a tap starts a take that ends on quiet, a hold one that
// ends when let go, a press while it listens ends it.
import Icon from "@pw/components/Icon.vue";
import Spinner from "@pw/components/Spinner.vue";
import ChatIcon from "@pw/window/chat/ChatIcon.vue";
import { t } from "../lib/i18n";
import type { Voice } from "../lib/voice";

const props = defineProps<{ voice: Voice; small?: boolean; disabled?: boolean }>();
</script>

<template>
  <button
    type="button"
    class="mic"
    :class="{ big: !props.small }"
    data-h="btn"
    :data-cut="props.small ? 5 : 6"
    :data-tone="props.voice.phase.value === 'listening' ? 'bad' : undefined"
    :style="props.small ? 'flex:none;width:48px;padding:0;justify-content:center' : 'flex:none;width:52px;padding:0!important'"
    :aria-label="t(props.voice.phase.value === 'listening' ? 'voice.stop' : 'voice.title')"
    :aria-pressed="props.voice.phase.value === 'listening'"
    :disabled="props.disabled || props.voice.phase.value === 'writing'"
    @pointerdown.prevent="props.voice.press()"
    @pointerup="props.voice.release()"
    @pointercancel="props.voice.release()"
    @keydown.enter.prevent="props.voice.tap()"
    @keydown.space.prevent="props.voice.tap()"
  >
    <Spinner v-if="props.voice.phase.value === 'writing' || props.voice.phase.value === 'starting'" :size="16" />
    <Icon v-else-if="props.voice.phase.value === 'listening'" name="stop" :size="16" />
    <ChatIcon v-else name="mic" :size="18" />
  </button>
</template>
