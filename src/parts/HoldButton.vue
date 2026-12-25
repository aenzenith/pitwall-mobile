<script setup lang="ts">
// A button that acts when it is held: the kit charges its plate and fires as it fills, so a thumb
// that brushes it in a pocket or while scrolling gives nothing away. Who can't hold (a screen
// reader, a keyboard) or doesn't want to (Ayarlar › Görünüm ve kullanım) is asked a question first
// instead: never one bare tap.
import { ref } from "vue";
import Confirm from "./Confirm.vue";
import { tap } from "../lib/comfort";
import { t } from "../lib/i18n";
import { toast } from "../lib/store";

defineOptions({ inheritAttrs: false });
const props = defineProps<{ tone?: "claude" | "codex" | "antigravity" | "run" | "bad"; disabled?: boolean; /** What it says, held and tapped. */ held: string; tapped: string; /** The question a tap asks. */ title: string; body: string; /** One of the lesser ways: not the lit one. */ plain?: boolean }>();
const emit = defineEmits<{ (e: "fire", from: HTMLElement): void }>();

const el = ref<HTMLButtonElement | null>(null);
const asking = ref(false);
let fired = 0;

function fire(): void {
  if (props.disabled || tap.value || !el.value) return;
  fired = performance.now();
  navigator.vibrate?.(14);
  emit("fire", el.value);
}
function click(event: MouseEvent): void {
  // The hold's own click, after it fired.
  if (performance.now() - fired < 1500 && event.detail !== 0) return;
  if (tap.value || event.detail === 0) asking.value = true;
  else toast(t("night.holdHint"), "warn");
}
function yes(): void {
  asking.value = false;
  if (el.value && !props.disabled) emit("fire", el.value);
}
</script>

<template>
  <button
    ref="el"
    v-bind="$attrs"
    type="button"
    class="holdb"
    data-h="btn"
    :data-primary="plain ? undefined : ''"
    :data-tone="tone"
    :data-hold="tap ? undefined : 'ask'"
    data-cut="6"
    :disabled="disabled"
    @hfire="fire"
    @contextmenu.prevent
    @click="click"
  >
    <slot />{{ tap ? tapped : held }}
  </button>
  <Confirm v-if="asking" :title="title" :body="body" :button="tapped" :tone="tone" @ok="yes" @close="asking = false" />
</template>
