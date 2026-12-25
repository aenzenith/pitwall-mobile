<script setup lang="ts">
import { computed, ref } from "vue";
import Icon from "@pw/components/Icon.vue";
import Back from "../parts/Back.vue";
import Confirm from "../parts/Confirm.vue";
import { t } from "../lib/i18n";
import { canManage, sign, toast, view } from "../lib/store";
import type { RunRow } from "../lib/types";

const runs = computed(() => (view.value?.runs ?? []).filter((run) => !run.hidden));
const red = computed(() => runs.value.filter((run) => run.run === "failed"));
const open = computed(() => runs.value.filter((run) => run.pull !== "none" && run.run !== "failed"));
const giving = ref<RunRow | null>(null);
const busy = ref(false);

async function give(): Promise<void> {
  const run = giving.value;
  if (!run || busy.value) return;
  busy.value = true;
  const done = await sign("run.give", { project: run.project }, t("checkpoint.giveTitle", { name: run.projectName }));
  busy.value = false;
  if (done) {
    giving.value = null;
    toast(t("checkpoint.given", { name: run.projectName }));
  }
}
const tone = (run: RunRow): string => (run.run === "running" ? "warn" : run.run === "passed" ? "run" : run.run === "stopped" ? "idle" : "off");
</script>

<template>
  <Back :title="t('checkpoint.title')" :sub="t('checkpoint.sub', { red: red.length })" />
  <div class="body scroll">
    <section v-for="run in red" :key="run.project" data-h="card" data-tone="bad" data-cut="6" class="pad col" style="gap:8px">
      <div style="display:flex;align-items:center;gap:9px"><span class="bad-t"><Icon name="flag" :size="16" /></span><span class="strong-t" style="font-weight:600;flex:1">{{ t("checkpoint.redTitle", { name: run.projectName }) }}</span></div>
      <p class="p s">{{ run.host === "github" ? "GitHub" : "Bitbucket" }} · <span class="bad-t">{{ t("checkpoint.run.failed") }}</span></p>
      <div class="row2"><button type="button" data-h="btn" data-primary data-tone="claude" data-cut="5" style="height:40px" :disabled="!canManage" @click="giving = run">{{ t("checkpoint.give") }}</button></div>
    </section>
    <template v-if="open.length">
      <div class="lbl"><span>{{ t("checkpoint.open") }}</span></div>
      <section data-h="card" data-cut="6" style="padding:2px 6px">
        <div data-h="list">
          <div v-for="run in open" :key="run.project" class="r" data-h="row" style="min-height:48px"><span class="mk"><span data-h="dot" :data-tone="tone(run)" :data-pulse="run.run === 'running' ? '' : undefined"></span></span><span class="tx"><span class="nm" style="font-size:calc(var(--fs)*13.5px)">{{ run.projectName }}</span><span class="ln" :class="{ 'warn-t': run.run === 'running' }">{{ t(`checkpoint.run.${run.run}`) }} · {{ t(`checkpoint.pull.${run.pull}`) }}</span></span></div>
        </div>
      </section>
    </template>
    <p v-if="!red.length && !open.length" class="p s" style="padding:14px 6px">{{ t(view ? "checkpoint.none" : "common.loading") }}</p>
  </div>
  <Confirm v-if="giving" :title="t('checkpoint.giveAsk', { name: giving.projectName })" :body="t('checkpoint.giveBody')" :button="t('checkpoint.giveButton')" tone="claude" :busy="busy" @ok="give" @close="giving = null" />
</template>
