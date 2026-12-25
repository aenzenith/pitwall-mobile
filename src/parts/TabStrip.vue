<script setup lang="ts">
// The other tabs of the same project, over a terminal or a chat: one touch and that one takes the
// page's place, with nothing to go back through.
import { computed, nextTick, onMounted, ref } from "vue";
import AgentMark from "@pw/components/AgentMark.vue";
import Icon from "@pw/components/Icon.vue";
import { t } from "../lib/i18n";
import { replace, view } from "../lib/store";
import { agentOf, asks, atWork } from "../lib/term";
import type { TabRow } from "../lib/types";

const props = defineProps<{ tab: TabRow }>();
const tabs = computed(() => (view.value?.tabs ?? []).filter((each) => each.project === props.tab.project));
const strip = ref<HTMLElement | null>(null);
onMounted(() =>
  nextTick(() => {
    const on = strip.value?.querySelector<HTMLElement>(".on");
    if (on && strip.value) strip.value.scrollLeft = on.offsetLeft - (strip.value.clientWidth - on.offsetWidth) / 2;
  }),
);
const says = (each: TabRow): string => (asks(each) ? t(`term.state.${each.state}`) : atWork(each) ? t("term.state.working") : "");
</script>

<template>
  <nav v-if="tabs.length > 1" ref="strip" class="strip" data-h="list" data-hclip :aria-label="t('nav.terminal')">
    <button v-for="each in tabs" :key="each.id" type="button" class="tb" data-h="row" :class="{ on: each.id === tab.id }" :aria-current="each.id === tab.id ? 'page' : undefined" @click="each.id !== tab.id && replace('tab', { id: each.id })">
      <AgentMark v-if="agentOf(each.kind)" :agent="agentOf(each.kind)!" :size="15" /><Icon v-else name="terminal" :size="15" />
      <span>{{ each.name }}</span>
      <span v-if="says(each)" data-h="dot" :data-tone="agentOf(each.kind) ?? 'claude'" :data-pulse="asks(each) ? '' : undefined" :data-state="asks(each) ? undefined : 'work'" role="img" :aria-label="says(each)"></span>
    </button>
  </nav>
</template>
