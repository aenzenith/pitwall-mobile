<script setup lang="ts">
// One card of the Overview's deck: a permission, a question or a finished turn, dealt with where it
// stands. What can't be shown whole on it is never answered on it: a long command opens first, and a
// dialog of several questions, a plan or a form has its own page (views/Wait), a tap on the head away.
import { computed, nextTick, onBeforeUnmount, ref, toRef, watch } from "vue";
import Icon from "@pw/components/Icon.vue";
import AgentMark from "@pw/components/AgentMark.vue";
import ChatAsk from "./ChatAsk.vue";
import HoldButton from "./HoldButton.vue";
import Mic from "./Mic.vue";
import VoiceTake from "./VoiceTake.vue";
import { ago } from "../lib/format";
import { t } from "../lib/i18n";
import { md } from "../lib/md";
import { canAnswer, go, macTakesAll, now } from "../lib/store";
import type { WaitRow } from "../lib/types";
import { useWait } from "../lib/wait";

const props = defineProps<{ wait: WaitRow; near: boolean; index: number; total: number }>();
const emit = defineEmits<{ (e: "done", from: HTMLElement | null, works: boolean): void }>();

/** The button pressed last: where the light leaves from once the answer went. */
let pressed: HTMLElement | null = null;
let works = true;
const w = useWait(props.wait.handle, { leave: () => emit("done", pressed, works), near: toRef(props, "near") });
const { got, gone, failed, stale, sending, picked, words, reply, voice, parsed, rows, answerable, form, review, chatCard, multi, isFree, yes, no, agent, ticked, load, commandAlone, blindLines, mayAllow, whole: all, print, allow, deny, stop, freeOn, canSend, toggle, sendChoice, answerChat, sendReply, seenIt } = w;
const note = (event: Event): void => {
  const button = (event.target as Element).closest?.("button");
  if (button) pressed = button as HTMLElement;
};
const seen = (): void => {
  works = false;
  seenIt();
};
const page = (): void => go("wait", { handle: props.wait.handle });

const name = computed(() => props.wait.name ?? null);
const line = computed(() => (props.wait.kind === "permission" ? (props.wait.tool ? t("home.permissionTool", { tool: props.wait.tool }) : t("home.permission")) : t(`home.kind.${props.wait.kind}`)));
const lineTone = computed(() => (props.wait.kind === "permission" || props.wait.kind === "question" ? `${props.wait.agent}-t` : props.wait.kind === "blocked" ? "warn-t" : ""));

const ready = computed(() => got.value !== null && !gone.value && !failed.value);
const asks = computed(() => ready.value && (got.value!.kind === "permission" || got.value!.kind === "question"));
/** Answered on the card: a dialog the phone reads, but for a form of several questions; a chat's one
 * question, or its tool while all of it is short enough to read here. */
const chatHere = computed(() => {
  const request = chatCard.value?.request;
  if (!request) return false;
  if (request.tool_name === "AskUserQuestion") return (request.input?.questions?.length ?? 0) === 1;
  if (request.subtype !== "can_use_tool" || request.tool_name === "ExitPlanMode") return false;
  const text = JSON.stringify(request.input ?? {});
  return text.length < 320 && text.split("\\n").length < 6;
});
/** The first question of one that is too long for the card. */
const first = computed(() => parsed.value?.question || (chatCard.value?.request?.input?.questions?.[0]?.question as string | undefined) || "");
const here = computed(() => asks.value && ((!!parsed.value && answerable.value && !form.value && !review.value) || chatHere.value));

/* ---------- what is asked, shown whole before a yes is offered ---------- */
const command = computed(() => (got.value?.kind !== "permission" || !parsed.value ? "" : commandAlone.value ? parsed.value.command ?? "" : blindLines.value.join("\n")));
const box = ref<HTMLElement | null>(null);
/** Longer than its box; until it was measured it counts as longer. Measured again whenever the box
 * or its words change size: a phone turned upright wraps what fitted lying down. */
const long = ref(true);
const opened = ref(false);
const fits = (): boolean => !!box.value && box.value.scrollHeight <= box.value.clientHeight + 2;
const measure = (): void => void (long.value = !fits());
watch(command, () => {
  long.value = true;
  opened.value = false;
}, { flush: "sync" });
const sized = new ResizeObserver(measure);
watch([box, command], () => {
  sized.disconnect();
  if (!box.value) return;
  sized.observe(box.value);
  for (const words of box.value.children) sized.observe(words);
  measure();
}, { flush: "post" });
onBeforeUnmount(() => sized.disconnect());
const whole = computed(() => !command.value || opened.value || !long.value);
/** Asked of the box itself once more as the yes goes. */
const allowSeen = (): void => void ((!command.value || opened.value || fits()) && allow());

const last = computed(() => (ready.value && !asks.value ? got.value?.last ?? "" : ""));
const replying = ref(false);
const field = ref<HTMLTextAreaElement | null>(null);
async function startReply(): Promise<void> {
  replying.value = true;
  await nextTick();
  field.value?.focus({ preventScroll: true });
}
const maySend = computed(() => canAnswer.value && got.value?.kind === "finished" && got.value.tab !== null);
</script>

<template>
  <article class="wc" data-h="pane" data-cut="16 5 16 5" :aria-label="`${index + 1} / ${total}`" @click.capture="note" @pointerdown.capture="note">
    <button type="button" class="wh" @click="page">
      <span class="mk"><AgentMark :agent="wait.agent" :size="20" /></span>
      <span class="tx"><strong :class="{ nofill: !name }">{{ name ?? t("home.newSession") }}</strong><span class="ln">{{ wait.projectName }} · <b :class="lineTone">{{ line }}</b></span></span>
      <span class="tm">{{ ago(wait.since, now) }}</span>
    </button>

    <p v-if="stale" class="p s bad-t" role="status">{{ t("wait.stale") }}</p>
    <template v-if="failed">
      <p class="p">{{ t("wait.failed") }}</p>
      <div class="acts hand"><button type="button" class="most" data-h="btn" data-cut="6" @click="load"><Icon name="restart" :size="17" />{{ t("term.retry") }}</button></div>
    </template>
    <p v-else-if="gone" class="p">{{ t("wait.gone") }}</p>
    <p v-else-if="!ready" class="p">{{ t("common.loading") }}</p>

    <!-- A permission -->
    <template v-else-if="here && parsed && got!.kind === 'permission'">
      <div v-if="command" ref="box" class="cmd" :class="opened ? 'all' : { cut: true, long }" data-h="screen" data-cut="4"><span>{{ command }}</span></div>
      <p v-if="parsed.note" class="p s">{{ parsed.note }}</p>
      <p v-if="!mayAllow" class="p s">{{ t("wait.unreadable") }}</p>
      <div v-if="!canAnswer && !whole" class="acts hand"><button type="button" class="most" data-h="btn" data-cut="6" @click="opened = true"><Icon name="eye" :size="18" />{{ t("night.seeAll") }}</button></div>
      <div v-if="canAnswer" class="acts hand">
        <button v-if="no" type="button" data-h="btn" data-cut="6" :disabled="sending" @click="deny">{{ t("wait.deny") }}</button>
        <button v-if="!whole" type="button" class="most" data-h="btn" data-primary data-cut="6" @click="opened = true"><Icon name="eye" :size="18" />{{ t("night.seeAll") }}</button>
        <HoldButton v-else-if="yes && mayAllow" :key="print" class="most" :tone="agent" :disabled="sending" :held="t('night.holdAllow')" :tapped="t('wait.allowOnce')" :title="t('night.allowAsk')" :body="all" @fire="allowSeen"><Icon name="shield" :size="18" /></HoldButton>
        <button type="button" class="ib" data-h="btn" data-cut="6" :aria-label="t('night.more')" @click="page"><Icon name="more" :size="18" /></button>
      </div>
    </template>

    <!-- A question -->
    <template v-else-if="here && parsed">
      <p class="q">{{ parsed.question }}</p>
      <div data-h="list" class="opts" :role="multi ? 'group' : 'radiogroup'" :aria-label="parsed.question">
        <button v-for="row in rows" :key="row.n" type="button" class="opt" data-h="row" :role="multi ? 'checkbox' : 'radio'" :aria-checked="multi ? ticked.has(row.n) : picked === row.n" :disabled="!canAnswer" @click="multi ? toggle(row) : (picked = row.n)">
          <span data-h="check" :aria-checked="multi ? ticked.has(row.n) : picked === row.n"></span>
          <span class="optx"><span>{{ isFree(row) ? t("wait.other") : row.label }}</span><span v-if="row.description && !isFree(row)" class="optd">{{ row.description }}</span></span>
        </button>
      </div>
      <label v-if="freeOn" data-h="field" class="fld" data-cut="5"><input v-model="words" :placeholder="t('wait.otherHint')" autocomplete="off" /></label>
      <div v-if="canAnswer" class="acts hand">
        <button type="button" data-h="btn" data-cut="6" :disabled="sending" @click="stop">{{ t("term.chat.stop") }}</button>
        <button type="button" class="most" data-h="btn" data-primary :data-tone="agent" data-cut="6" :disabled="!canSend || sending" @click="sendChoice"><Icon name="send" :size="17" />{{ t("wait.sendAnswer") }}</button>
      </div>
    </template>

    <!-- A chat's card, short enough to read here -->
    <ChatAsk v-else-if="here && chatCard" :key="chatCard.requestId" brief :card="chatCard" :tone="agent" :can="canAnswer && !sending" :full="macTakesAll" :modes="got?.chat?.modes" @answer="answerChat" @more="page" />

    <!-- What has its own page -->
    <template v-else-if="asks">
      <p class="p">{{ first || t("night.longer") }}</p>
      <div class="acts hand"><button type="button" class="most" data-h="btn" data-primary :data-tone="agent" data-cut="6" @click="page"><Icon name="eye" :size="18" />{{ t("night.openCard") }}</button></div>
    </template>

    <!-- A finished turn -->
    <template v-else>
      <button type="button" class="last md" :aria-label="t('wait.last')" @click="page"><span v-if="last" v-html="md(last)"></span><span v-else class="p">{{ t("wait.noLast") }}</span></button>
      <template v-if="replying">
        <label data-h="field" class="fld area" data-cut="5"><textarea ref="field" v-model="reply" :placeholder="t('wait.replyHint')" autocomplete="off" autocapitalize="sentences"></textarea></label>
        <VoiceTake v-if="voice.on.value" :voice="voice" :tone="agent" />
        <div class="acts hand">
          <button type="button" data-h="btn" data-cut="6" @click="replying = false">{{ t("common.cancel") }}</button>
          <Mic v-if="voice.on.value" :voice="voice" small />
          <button type="button" class="most" data-h="btn" data-primary :data-tone="agent" data-cut="6" :disabled="!reply.trim() || sending" @click="sendReply"><Icon name="send" :size="17" />{{ t("common.send") }}</button>
        </div>
      </template>
      <div v-else class="acts hand">
        <button type="button" :class="{ most: !maySend }" data-h="btn" data-cut="6" @click="seen">{{ t("wait.seen") }}</button>
        <button v-if="maySend" type="button" class="most" data-h="btn" data-primary :data-tone="agent" data-cut="6" @click="startReply"><Icon name="reply" :size="18" />{{ t("wait.reply") }}</button>
      </div>
    </template>
  </article>
</template>
