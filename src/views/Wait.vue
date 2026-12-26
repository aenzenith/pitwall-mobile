<script setup lang="ts">
// A wait's own page (lib/wait): everything the dialog, the chat's card or the finished turn offers.
import Icon from "@pw/components/Icon.vue";
import AgentMark from "@pw/components/AgentMark.vue";
import Back from "../parts/Back.vue";
import ChatAsk from "../parts/ChatAsk.vue";
import HoldButton from "../parts/HoldButton.vue";
import Lock from "../parts/Lock.vue";
import Mic from "../parts/Mic.vue";
import VoiceTake from "../parts/VoiceTake.vue";
import { ago } from "../lib/format";
import { t } from "../lib/i18n";
import { md } from "../lib/md";
import { back, canAnswer, go, leaver, macTakesAll, now, terminalRight } from "../lib/store";
import { useWait } from "../lib/wait";

const props = defineProps<{ handle: string }>();
const { got, gone, failed, stale, sending, picked, words, reply, voice, waiting, parsed, rows, barredRows, answerable, form, review, chatCard, multi, isFree, yes, no, tab, agent, ticked, load, answer, commandAlone, blindLines, mayAllow, detail, whole, print, allow, deny, stop, freeOn, canSend, tickN, toggle, sendChoice, answerChat, extras, reviewSend, sendReply, seenIt, title, sub } = useWait(props.handle, { leave: leaver() });
</script>

<template>
  <Back :title="title" :sub="sub" />
  <div v-if="gone" class="center"><span class="faint-t"><Icon name="check" :size="30" /></span><p class="p">{{ t("wait.gone") }}</p><button type="button" class="big" data-h="btn" data-cut="6" @click="back()">{{ t("common.back") }}</button></div>
  <div v-else-if="failed" class="center"><span class="faint-t"><Icon name="info" :size="30" /></span><p class="p">{{ t("wait.failed") }}</p><button type="button" class="big" data-h="btn" data-cut="6" @click="load">{{ t("term.retry") }}</button></div>
  <div v-else-if="!got" class="center"><p class="p">{{ t("common.loading") }}</p></div>

  <!-- A permission or a question in a tab of Pitwall's -->
  <div v-else-if="got.kind === 'permission' || got.kind === 'question'" class="body scroll">
    <section v-if="stale" data-h="card" data-tone="bad" data-cut="6" class="pad" style="display:flex;gap:10px">
      <span class="bad-t" style="margin-top:2px"><Icon name="info" :size="17" /></span>
      <div><div class="strong-t" style="font-weight:600">{{ t("wait.stale") }}</div><p class="p s" style="margin-top:3px">{{ t(`wait.staleHint.${agent}`) }}</p></div>
    </section>

    <template v-if="parsed && answerable">
      <section data-h="card" :data-tone="agent" data-cut="6" class="pad col" style="gap:10px">
        <div style="display:flex;align-items:center;gap:9px"><AgentMark :agent="agent" :size="16" /><span class="strong-t" style="font-weight:600;font-size:calc(var(--fs)*15.5px);flex:1">{{ got.kind === "question" ? t("wait.asks") : t("wait.permission") }}</span><span class="mt faint-t" style="font-size:calc(var(--fs)*12.5px)">{{ ago(waiting?.since, now) }}</span></div>
        <div v-if="got.kind === 'permission' && got.tool" class="lbl" style="padding:2px 0 0"><span lang="en">{{ got.tool }}</span></div>
        <div v-if="got.kind === 'question' && form" class="lbl" style="padding:2px 0 0"><span>{{ review ? t("wait.form.review") : t("wait.form.step", { n: (parsed.tab ?? 0) + 1, all: parsed.tabs.length }) }}</span><b v-if="!review && parsed.header">{{ parsed.header }}</b></div>
        <p v-if="got.kind === 'question' && !review" class="p" style="color:var(--ink);font-size:calc(var(--fs)*15px)">{{ parsed.question }}</p>
        <div v-if="review && parsed.answers.length" class="scr" data-h="screen">{{ parsed.answers.join("\n") }}</div>
        <div v-if="got.kind === 'permission' && commandAlone" class="scr" data-h="screen">{{ parsed.command }}</div>
        <div v-else-if="got.kind === 'permission' && blindLines.length" class="scr" data-h="screen">{{ blindLines.join("\n") }}</div>
        <p v-if="got.kind === 'permission' && !mayAllow" class="p s" style="color:var(--ink)">{{ t("wait.unreadable") }}</p>
        <p v-if="got.kind === 'permission' && parsed.note" class="p s" style="color:var(--soft)">{{ parsed.note }}</p>
        <p v-if="got.kind === 'question' && multi" class="hint" style="margin:0">{{ t("wait.multiHint") }}<template v-if="tickN"> · {{ t("wait.pickedN", { n: tickN }) }}</template></p>
        <div v-if="got.kind === 'question' && !review" data-h="list" style="margin:2px -6px 0">
          <div v-for="row in rows" :key="row.n" class="opt" data-h="row" data-press :data-sel="(multi ? ticked.has(row.n) : picked === row.n) ? 1 : undefined" @click="multi ? toggle(row) : (picked = row.n)">
            <span data-h="check" :aria-checked="multi ? ticked.has(row.n) : picked === row.n"></span>
            <span class="optx"><span>{{ isFree(row) ? t("wait.other") : row.label }}</span><span v-if="row.description && !isFree(row)" class="optd">{{ row.description }}</span></span>
          </div>
        </div>
        <label v-if="got.kind === 'question' && freeOn" data-h="field" class="fld" data-cut="5"><input v-model="words" :placeholder="t('wait.otherHint')" autocomplete="off" /></label>
        <div v-if="barredRows.length && canAnswer" class="col" style="gap:6px">
          <div data-h="list" style="margin:0 -6px">
            <button v-for="row in barredRows" :key="row.n" type="button" class="r barred" data-h="row" disabled style="min-height:44px"><span class="faint-t" style="display:flex"><Icon name="lock" :size="15" /></span><span class="tx"><span class="nm" style="font-weight:500;font-size:calc(var(--fs)*13.5px)">{{ row.label }}</span></span><span class="mt">{{ macTakesAll ? t("wait.barred") : t("ask.newerShort") }}</span></button>
          </div>
          <p class="hint" style="margin:0">{{ macTakesAll ? t("wait.barredBlind") : t("ask.newer") }}</p>
        </div>
        <div class="enc"><Lock /><span>{{ t("wait.encrypted") }}</span></div>
      </section>
      <div class="sp"></div>
      <section v-if="!canAnswer" data-h="card" data-cut="6" class="pad" style="display:flex;gap:10px;margin-bottom:14px">
        <span class="faint-t" style="margin-top:2px"><Icon name="eye" :size="17" /></span>
        <p class="p s" style="color:var(--ink)">{{ t("wait.watchOnly") }}</p>
      </section>
      <template v-else-if="got.kind === 'permission'">
        <div class="col">
          <HoldButton v-if="yes && mayAllow" :key="print" class="big wide" :tone="agent" :disabled="sending" :held="t('night.holdAllowOnce')" :tapped="t('wait.allowOnce')" :title="t('night.allowAsk')" :body="whole" @fire="allow"><Icon name="shield" :size="17" /></HoldButton>
          <HoldButton v-for="row in extras" :key="`${print}:${row.n}`" class="big wide extra" plain :disabled="sending" :held="row.label" :tapped="row.label" :title="t('night.allowAsk')" :body="whole" @fire="answer([String(row.n)], detail)" />
          <div class="row2">
            <button v-if="no" type="button" class="big" data-h="btn" data-cut="6" :disabled="sending" @click="deny">{{ t("wait.deny") }}</button>
            <button type="button" class="big" data-h="btn" data-cut="6" :disabled="sending" @click="stop">{{ t("wait.esc") }}</button>
          </div>
        </div>
        <p class="hint" style="padding:2px 4px 14px">{{ macTakesAll ? t("wait.permissionHintAll") : t("wait.permissionHint") }}</p>
      </template>
      <div v-else-if="review" class="row2" style="margin-bottom:16px">
        <button type="button" class="big" data-h="btn" data-cut="6" :disabled="sending" @click="stop">{{ t("wait.esc") }}</button>
        <button type="button" class="big" data-h="btn" data-primary :data-tone="agent" data-cut="6" :disabled="!reviewSend || sending" @click="reviewSend && answer([String(reviewSend.n)], '')"><Icon name="send" :size="16" />{{ t("wait.form.send") }}</button>
      </div>
      <div v-else class="row2" style="margin-bottom:16px">
        <button type="button" class="big" data-h="btn" data-cut="6" :disabled="sending" @click="stop">{{ t("wait.esc") }}</button>
        <button type="button" class="big" data-h="btn" data-primary :data-tone="agent" data-cut="6" :disabled="!canSend || sending" @click="sendChoice"><Icon name="send" :size="16" />{{ t("wait.sendAnswer") }}</button>
      </div>
    </template>

    <!-- A chat's card: answered here as the chat answers it -->
    <template v-else-if="chatCard">
      <section data-h="card" :data-tone="agent" data-cut="6" class="pad col" style="gap:10px">
        <ChatAsk :key="chatCard.requestId" :card="chatCard" :tone="agent" :can="canAnswer && !sending" :full="macTakesAll" :modes="got?.chat?.modes" @answer="answerChat" />
        <div class="enc"><Lock /><span>{{ t("wait.encrypted") }}</span></div>
      </section>
      <div class="sp"></div>
      <section v-if="!canAnswer" data-h="card" data-cut="6" class="pad" style="display:flex;gap:10px;margin-bottom:14px">
        <span class="faint-t" style="margin-top:2px"><Icon name="eye" :size="17" /></span>
        <p class="p s" style="color:var(--ink)">{{ t("wait.watchOnly") }}</p>
      </section>
    </template>

    <!-- A dialog the phone can't read -->
    <template v-else>
      <section data-h="card" :data-tone="agent" data-cut="6" class="pad col" style="gap:8px">
        <div style="display:flex;align-items:center;gap:9px"><AgentMark :agent="agent" :size="16" /><span class="strong-t" style="font-weight:600;font-size:calc(var(--fs)*15.5px);flex:1">{{ got.kind === "question" ? t("wait.asks") : t("wait.permission") }}</span><span class="mt faint-t" style="font-size:calc(var(--fs)*12.5px)">{{ ago(waiting?.since, now) }}</span></div>
        <div v-if="got.tool" class="lbl" style="padding:2px 0 0"><span lang="en">{{ got.tool }}</span></div>
        <p class="p s" style="color:var(--ink)">{{ got.dialog ? t("wait.cantRead") : tab !== null && terminalRight !== "off" ? t("wait.inChat") : t("wait.onMac") }}</p>
      </section>
      <div class="sp"></div>
      <button v-if="tab !== null && terminalRight !== 'off'" type="button" class="big wide" data-h="btn" data-primary :data-tone="agent" data-cut="6" style="margin-bottom:16px" @click="go('tab', { id: tab })">{{ t("wait.openTab") }}</button>
    </template>
  </div>

  <!-- A finished turn -->
  <div v-else class="body scroll">
    <div class="lbl"><span>{{ got.kind === "blocked" ? t("wait.blocked") : t("wait.last") }}</span></div>
    <section data-h="card" data-cut="6" class="pad md"><div v-if="got.last" v-html="md(got.last)"></div><p v-else class="p">{{ t("wait.noLast") }}</p></section>
    <div class="sp"></div>
    <template v-if="canAnswer && got.kind === 'finished' && got.tab === null">
      <p class="hint" style="padding:0 4px 4px">{{ t("wait.elsewhere") }}</p>
      <button type="button" class="big wide" data-h="btn" data-cut="6" style="margin-bottom:14px" @click="seenIt">{{ t("wait.seen") }}</button>
    </template>
    <template v-else-if="canAnswer && got.kind === 'finished'">
      <label data-h="field" class="fld area" data-cut="5"><textarea v-model="reply" :placeholder="t('wait.replyHint')" autocomplete="off" autocapitalize="sentences"></textarea></label>
      <VoiceTake v-if="voice.on.value" :voice="voice" :tone="agent" />
      <div class="row2" style="margin-bottom:14px">
        <Mic v-if="voice.on.value" :voice="voice" />
        <button type="button" class="big" data-h="btn" data-cut="6" @click="seenIt">{{ t("wait.seen") }}</button>
        <button type="button" class="big" data-h="btn" data-primary :data-tone="agent" data-cut="6" :disabled="!reply.trim() || sending" @click="sendReply"><Icon name="send" :size="16" />{{ t("wait.reply") }}</button>
      </div>
    </template>
    <button v-else type="button" class="big wide" data-h="btn" data-cut="6" style="margin-bottom:14px" @click="seenIt">{{ t("wait.seen") }}</button>
  </div>
</template>
