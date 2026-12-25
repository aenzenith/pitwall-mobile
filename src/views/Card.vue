<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import Icon from "@pw/components/Icon.vue";
import Back from "../parts/Back.vue";
import Sheet from "../parts/Sheet.vue";
import Mic from "../parts/Mic.vue";
import VoiceTake from "../parts/VoiceTake.vue";
import { joined, useVoice } from "../lib/voice";
import { t } from "../lib/i18n";
import { ago } from "../lib/format";
import { md } from "../lib/md";
import { ask, canAnswer, canManage, leaver, now, project, sign, toast } from "../lib/store";
import type { CardRow } from "../lib/types";

const props = defineProps<{ id: string; project: string | null }>();
const leave = leaver();
const card = ref<CardRow | null>(null);
const last = ref<string | null>(null);
const replying = ref(false);
const reply = ref("");
const busy = ref(false);
// The reply's mic: what is said goes into the box, never sent by itself; the take goes with the sheet.
const voice = useVoice({ project: () => props.project, put: (text) => (reply.value = joined(reply.value, text)) });
watch(replying, (open) => {
  if (!open) voice.cancel();
});

const p = computed(() => project(props.project));
const session = computed(() => (p.value?.sessions ?? []).find((s) => !!s.cardId && s.cardId === card.value?.id) ?? null);
// The Mac writes a reply only into a tab of its own.
const reachable = computed(() => session.value?.place === "pitwall" || session.value?.place === "chat");
const waitSince = computed(() => session.value?.since ?? null);
const tone = computed(() => (card.value?.column === "review" ? "warn" : card.value?.column === "work" ? card.value.agent : undefined));

onMounted(async () => {
  card.value = await ask<CardRow>("card.get", { id: props.id });
  if (session.value) last.value = (await ask<{ text: string | null }>("session.last", { handle: session.value.handle }))?.text ?? null;
});

async function done(): Promise<void> {
  if (!card.value || busy.value) return;
  busy.value = true;
  const ok = await sign("card.done", { id: card.value.id }, t("card.doneTitle"), card.value.title);
  busy.value = false;
  if (ok) {
    toast(t("card.doneToast"));
    leave();
  }
}
async function again(): Promise<void> {
  if (!card.value || busy.value) return;
  busy.value = true;
  const ok = await sign("card.give", { id: card.value.id }, t(`board.giveTitle.${card.value.agent}`), card.value.title);
  busy.value = false;
  if (ok) {
    toast(t(`board.given.${card.value.agent}`));
    leave();
  }
}
async function send(): Promise<void> {
  if (!session.value || !reply.value.trim() || busy.value) return;
  busy.value = true;
  const ok = await sign("session.reply", { handle: session.value.handle, text: reply.value.trim() }, t("wait.replyTitle", { project: p.value?.name ?? "" }), reply.value.trim().slice(0, 80));
  busy.value = false;
  if (ok) {
    replying.value = false;
    reply.value = "";
    toast(t("wait.replied"));
  }
}
</script>

<template>
  <Back :title="t('card.title')" :sub="card ? `${p?.name ?? ''} · ${t(`board.col.${card.column}`)}` : ''" />
  <div v-if="card" class="body scroll">
    <section data-h="card" :data-tone="tone" data-cut="6" class="pad col" style="gap:8px">
      <div style="display:flex;gap:8px;align-items:center"><span data-h="dot" :data-tone="tone ?? 'off'"></span><span :class="card.column === 'review' ? 'warn-t' : 'faint-t'" style="font-size:calc(var(--fs)*12.5px);font-weight:500">{{ t(`board.col.${card.column}`) }}<template v-if="waitSince"> · {{ ago(waitSince, now) }}</template></span></div>
      <div class="strong-t" style="font-weight:600;font-size:calc(var(--fs)*17px)">{{ card.title }}</div>
      <p v-if="card.note" class="p s" style="white-space:pre-wrap">{{ card.note }}</p>
    </section>
    <template v-if="last">
      <div class="lbl"><span>{{ t(`card.last.${card.agent}`) }}</span></div>
      <section data-h="card" data-cut="6" class="pad md" v-html="md(last)"></section>
    </template>
    <div class="sp"></div>
    <div v-if="card.column === 'review' || card.column === 'next'" class="col" style="margin-bottom:14px">
      <button v-if="card.column === 'review'" type="button" class="big wide" data-h="btn" data-primary data-tone="run" data-cut="6" :disabled="!canAnswer || busy" @click="done"><Icon name="check" :size="17" />{{ t("card.done") }}</button>
      <!-- "card.give" takes only a card that waits in Up next: a card in review is moved to Done or answered, never given again from here. -->
      <div class="row2">
        <button v-if="card.column === 'review' && session && reachable" type="button" class="big" data-h="btn" data-cut="6" :disabled="!canAnswer" @click="replying = true"><Icon name="reply" :size="16" />{{ t("wait.reply") }}</button>
        <button v-if="card.column === 'next'" type="button" class="big" data-h="btn" data-cut="6" :disabled="!canManage || busy" @click="again"><Icon name="play" :size="15" />{{ t(`board.give.${card.agent}`) }}</button>
      </div>
      <p v-if="card.column === 'review' && session && !reachable" class="hint" style="margin:0">{{ t("wait.elsewhere") }}</p>
    </div>
  </div>
  <Sheet v-if="replying" @close="replying = false">
    <p class="h2">{{ t("wait.reply") }}</p>
    <label data-h="field" class="fld area" data-cut="5"><textarea v-model="reply" :placeholder="t('wait.replyHint')"></textarea></label>
    <VoiceTake v-if="voice.on.value" :voice="voice" />
    <div class="row2">
      <Mic v-if="voice.on.value" :voice="voice" />
      <button type="button" class="big wide" data-h="btn" data-primary data-cut="6" :disabled="!reply.trim() || busy" @click="send"><Icon name="shield" :size="17" />{{ t("card.sendReply") }}</button>
    </div>
  </Sheet>
</template>
