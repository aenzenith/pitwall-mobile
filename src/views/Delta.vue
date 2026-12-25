<script setup lang="ts">
// Delta's own page: the conversation, its acts to tick, the box. Its face is the dock's: no second
// one up here. With nothing said yet, a few questions to begin with.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import Icon from "@pw/components/Icon.vue";
import Spinner from "@pw/components/Spinner.vue";
import Mic from "../parts/Mic.vue";
import VoiceTake from "../parts/VoiceTake.vue";
import { cards, deltaOn, draft, flip, has, read, run, send, sending, skip, talk, ticked, watching, working } from "../lib/delta";
import { t } from "../lib/i18n";
import { md } from "../lib/md";
import { reds } from "../lib/night";
import { canManage, view } from "../lib/store";
import { joined, useVoice } from "../lib/voice";

// The bar's mic: what is said goes into the field, never sent by itself (no project: whisper is given no folder's name).
const voice = useVoice({ project: () => null, put: (said) => (draft.value = joined(draft.value, said)) });
const scroller = ref<HTMLElement | null>(null);
watching.value = true;
onBeforeUnmount(() => (watching.value = false));

async function toEnd(): Promise<void> {
  await nextTick();
  if (scroller.value) scroller.value.scrollTop = scroller.value.scrollHeight;
}
onMounted(toEnd);
watch(() => [talk.value.length, cards.value.length, working.value], toEnd);

const fresh = computed(() => deltaOn.value && !talk.value.length && !cards.value.length);
const asks = computed(() => [t("night.ask.waits"), t("night.ask.done"), ...(reds.value.length ? [t("night.ask.red")] : []), t("night.ask.fuel")]);
function say(): void {
  const words = draft.value;
  if (!words.trim() || sending.value) return;
  draft.value = "";
  void send(words);
}
</script>

<template>
  <header v-if="fresh && read" class="top"><div class="grow"><h1 class="ttl">{{ t("night.askTitle") }}</h1><p class="sub">{{ t(canManage ? "night.askSub" : "delta.needManage") }}</p></div></header>
  <h1 v-else class="sr">Delta</h1>
  <div v-if="!view" class="center"><p class="p">{{ t("common.loading") }}</p></div>
  <div v-else-if="!deltaOn" class="center"><span class="faint-t"><Icon name="info" :size="34" /></span><p class="p">{{ t("delta.off") }}</p></div>
  <template v-else>
    <div ref="scroller" class="body scroll dtalk">
      <div class="push" aria-hidden="true"></div>
      <p v-if="!read && fresh" class="p">{{ t("common.loading") }}</p>
      <div v-else-if="fresh && canManage" class="sug"><button v-for="q in asks" :key="q" type="button" data-h="btn" data-cut="6" :disabled="sending" @click="send(q)">{{ q }}</button></div>
      <template v-for="(m, i) in talk" :key="i">
        <div v-if="m.role === 'user'" class="me" data-h="card" data-cut="8">{{ m.text }}</div>
        <div v-else class="md said" v-html="md(m.text)"></div>
      </template>
      <div v-if="working" class="wk" role="status"><Spinner :size="14" />{{ t("delta.working") }}</div>
      <section v-for="card in cards" :key="card.id" class="actc" data-h="card" data-tone="claude" data-cut="8">
        <h2 class="h2">{{ t("delta.wants") }}</h2>
        <p class="hint">{{ t("delta.tickHint") }}</p>
        <div data-h="list">
          <button v-for="act in card.acts" :key="act.n" type="button" class="opt" data-h="row" role="checkbox" :aria-checked="has(card, act.n)" @click="flip(card, act.n)">
            <span data-h="check" :aria-checked="has(card, act.n)"></span>
            <span class="optx">
              <span class="strong-t">{{ act.text }}</span>
              <span class="mono faint-t"><span lang="en">{{ act.tool }}</span><template v-if="act.project"> · {{ act.project }}</template></span>
              <span v-if="act.detail" class="scr" data-h="screen">{{ act.detail }}</span>
            </span>
          </button>
        </div>
        <div class="acts hand"><button type="button" data-h="btn" data-cut="6" :disabled="!canManage || sending" @click="skip(card)">{{ t("common.cancel") }}</button><button type="button" class="most" data-h="btn" data-primary data-tone="claude" data-cut="6" :disabled="!canManage || sending || !(ticked[card.id] ?? []).length" @click="run(card)"><Icon name="shield" :size="17" />{{ t("delta.doSelected") }}</button></div>
      </section>
    </div>
    <VoiceTake v-if="canManage && voice.on.value" class="vtake" :voice="voice" />
    <div v-if="canManage" class="foot hand">
      <label data-h="field" class="fld grow" data-cut="6"><input v-model="draft" enterkeyhint="send" :placeholder="t('delta.hint')" :aria-label="t('delta.hint')" autocomplete="off" @keydown.enter="say" /></label>
      <Mic v-if="voice.on.value" :voice="voice" small />
      <button type="button" class="ib" data-h="btn" data-primary data-cut="6" :disabled="!draft.trim() || sending" :aria-label="t('common.send')" @click="say"><Icon name="send" :size="18" /></button>
    </div>
    <p v-else-if="!fresh" class="foot hint">{{ t("delta.needManage") }}</p>
  </template>
</template>
