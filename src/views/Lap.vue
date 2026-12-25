<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import Icon from "@pw/components/Icon.vue";
import Back from "../parts/Back.vue";
import { t } from "../lib/i18n";
import { lapKind, lapWhen, when } from "../lib/format";
import { md } from "../lib/md";
import { ask, canManage, sign, toast, view } from "../lib/store";
import type { LapRow } from "../lib/types";

const props = defineProps<{ id: string }>();
const job = ref<LapRow | null>(null);
/** The last run: what its agent last said, and its script's last lines (never its command line). */
const result = ref<{ at: number; result: string; text: string | null; output?: string[] | null } | null>(null);
const busy = ref(false);

async function load(): Promise<void> {
  const list = await ask<{ jobs: LapRow[] }>("laps.list");
  job.value = list?.jobs.find((each) => each.id === props.id) ?? null;
  if (job.value?.last) result.value = await ask("lap.result", { id: props.id });
}
onMounted(load);
// A run that starts or ends on the Mac reaches the page by the laps' counts the view carries.
watch(() => { const laps = view.value?.laps; return laps ? `${laps.running}/${laps.unread}/${laps.failed}` : ""; }, () => void load());

const sub = computed(() => (job.value ? [job.value.projectName, lapKind(job.value), lapWhen(job.value.when)].filter(Boolean).join(" · ") : ""));

async function run(): Promise<void> {
  if (!job.value || busy.value) return;
  busy.value = true;
  if (await sign("lap.run", { id: job.value.id }, t("lap.runTitle", { name: job.value.name }), "", "lap")) toast(t("lap.started"));
  busy.value = false;
  await load();
}
async function pause(): Promise<void> {
  if (!job.value || busy.value) return;
  busy.value = true;
  await sign("lap.pause", { id: job.value.id, paused: !job.value.paused }, t(job.value.paused ? "laps.resumeTitle" : "lap.pauseTitle", { name: job.value.name }), "", "lap");
  busy.value = false;
  await load();
}
const tone = (r: string): string => (r === "ok" ? "run" : r === "failed" ? "bad" : r === "silent" ? "idle" : "warn");
</script>

<template>
  <Back :title="job?.name ?? t('laps.title')" :sub="sub" />
  <div v-if="job" class="body scroll">
    <div class="row2"><button type="button" class="big" data-h="btn" data-primary data-cut="6" :disabled="!canManage || busy || job.running || job.held" @click="run"><Icon name="play" :size="15" />{{ t("lap.run") }}</button><button type="button" class="big" data-h="btn" data-cut="6" :disabled="!canManage || busy || (job.paused && job.held)" @click="pause"><Icon :name="job.paused ? 'play' : 'pause'" :size="15" />{{ job.paused ? t("laps.resume") : t("lap.pause") }}</button></div>
    <p v-if="job.held" class="hint">{{ t("lap.held") }}</p>
    <template v-if="result?.result">
      <div class="lbl"><span>{{ t("lap.last") }}</span><b>{{ when(result.at) }}</b></div>
      <div v-if="result.output?.length" class="scr" data-h="screen" style="font-size:calc(var(--fs)*11.5px);line-height:1.6;max-height:42vh;overflow:auto"><div v-for="(l, i) in result.output" :key="i">{{ l || "\u200b" }}</div></div>
      <section v-if="result.text || !result.output?.length" data-h="card" data-cut="6" class="pad md"><div v-if="result.text" v-html="md(result.text)"></div><p v-else class="p" style="margin:0">{{ t("lap.noText") }}</p></section>
    </template>
    <template v-if="job.last">
      <div class="lbl"><span>{{ t("lap.runs") }}</span></div>
      <section data-h="card" data-cut="6" style="padding:2px 6px">
        <div data-h="list">
          <div class="r" data-h="row" style="min-height:42px"><span class="mk"><span data-h="dot" :data-tone="job.last.result ? tone(job.last.result) : 'run'" :data-pulse="job.last.result ? undefined : ''"></span></span><span class="tx"><span class="ln" style="color:var(--ink)">{{ when(job.last.at) }} · {{ job.last.result ? t(`lap.result.${job.last.result}`) : t("laps.runningNow") }}</span></span></div>
        </div>
      </section>
    </template>
    <p v-else class="p s" style="padding:6px">{{ t("lap.neverRun") }}</p>
  </div>
</template>
