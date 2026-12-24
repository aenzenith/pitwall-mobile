<script setup lang="ts">
// The canvases (Tuvaller): those not answered yet over the past ones, as the desktop lists them.
import AgentMark from "@pw/components/AgentMark.vue";
import Icon from "@pw/components/Icon.vue";
import Back from "../parts/Back.vue";
import { isOpen, openCanvases, pastCanvases } from "../lib/canvas";
import { ago } from "../lib/format";
import { t } from "../lib/i18n";
import { go, now } from "../lib/store";
</script>

<template>
  <Back :title="t('canvas.title')" :sub="openCanvases.length ? t('canvas.rowWaiting', { n: openCanvases.length }) : ''" />
  <div class="body scroll">
    <template v-if="openCanvases.length">
      <div class="lbl"><span>{{ t("canvas.listWaiting") }}</span><b>{{ openCanvases.length }}</b></div>
      <section data-h="card" data-tone="claude" data-cut="6" style="padding:4px 6px"><div data-h="list">
        <button v-for="c in openCanvases" :key="c.id" type="button" class="r" data-h="row" @click="go('canvas', { id: c.id })">
          <span class="mk"><AgentMark :agent="c.agent" :size="15" /></span>
          <span class="tx"><span class="nm">{{ c.title }}</span><span class="ln"><span class="pj">{{ c.projectName }}</span> · {{ !isOpen(c) ? t("canvas.homeHeld") : c.questions ? t("canvas.count", { n: c.questions }) : t("canvas.homeLooks") }}</span></span>
          <span class="mt">{{ ago(c.at, now) }}</span>
        </button>
      </div></section>
    </template>
    <template v-if="pastCanvases.length">
      <div class="lbl"><span>{{ t("canvas.past") }}</span><b>{{ pastCanvases.length }}</b></div>
      <section data-h="card" data-cut="6" style="padding:4px 6px"><div data-h="list">
        <button v-for="c in pastCanvases" :key="c.id" type="button" class="r" data-h="row" @click="go('canvas', { id: c.id })">
          <span class="mk faint-t"><Icon name="layout" :size="16" /></span>
          <span class="tx"><span class="nm">{{ c.title }}</span><span class="ln"><span class="pj">{{ c.projectName }}</span> · {{ t(c.answered ? "canvas.answered" : "canvas.notAnswered") }}</span></span>
          <span class="mt">{{ ago(c.at, now) }}</span>
        </button>
      </div></section>
    </template>
    <section v-if="!openCanvases.length && !pastCanvases.length" data-h="card" data-cut="6" class="pad"><p class="p s">{{ t("canvas.empty") }}</p></section>
  </div>
</template>
