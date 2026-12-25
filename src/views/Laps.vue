<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import Icon from "@pw/components/Icon.vue";
import AgentMark from "@pw/components/AgentMark.vue";
import Back from "../parts/Back.vue";
import { t } from "../lib/i18n";
import { lapKind, lapWhen, when } from "../lib/format";
import { ask, canManage, go, sign, view } from "../lib/store";
import type { LapRow } from "../lib/types";
import type { Agent } from "@pw/lib/types";

const jobs = ref<LapRow[]>([]);
async function load(): Promise<void> {
  const reply = await ask<{ jobs: LapRow[] }>("laps.list");
  if (reply) jobs.value = reply.jobs;
}
onMounted(load);
watch(() => view.value?.laps, load, { deep: true });

const runningJob = computed(() => jobs.value.find((job) => job.running) ?? null);
const rest = computed(() => jobs.value.filter((job) => job !== runningJob.value));
const sub = computed(() => `${t("laps.sub", { n: jobs.value.length })} · ${t("laps.subRun", { n: jobs.value.filter((job) => job.running).length })}`);

function end(job: LapRow): { text: string; cls: string; dot?: string } {
  if (job.paused) return { text: t("laps.paused"), cls: "faint-t" };
  // How it went wrong is said first, read or not: "New result" alone would hide a failure.
  const dot = job.last?.unread ? "claude" : undefined;
  switch (job.last?.result) {
    case "failed":
      return { text: t("laps.failed"), cls: "bad-t", dot };
    case "skipped":
      return { text: t("laps.skipped"), cls: "warn-t", dot };
    case "cut":
      return { text: t("laps.cut"), cls: "warn-t", dot };
  }
  if (dot) return { text: t("laps.newResult"), cls: "", dot };
  return job.last?.result === "silent" ? { text: t("laps.silent"), cls: "" } : { text: "", cls: "" };
}
const line = (job: LapRow): string => [lapWhen(job.when), job.next && !job.paused ? t("laps.next", { at: when(job.next) }) : "", job.kind !== "agent" ? lapKind(job) : ""].filter(Boolean).join(" · ");
const agentOf = (job: LapRow): Agent => job.agent;

async function resume(job: LapRow): Promise<void> {
  // A job an agent's script holds is let go on the Mac, beside its script: the Mac answers "refused".
  if (await sign("lap.pause", { id: job.id, paused: false }, t("laps.resumeTitle", { name: job.name }), "", "lap")) await load();
}
</script>

<template>
  <Back :title="t('laps.title')" :sub="sub" />
  <div class="body scroll">
    <section v-if="runningJob" data-h="card" data-tone="lap" data-cut="6" class="pad col" style="gap:8px">
      <div style="display:flex;align-items:center;gap:9px"><span data-h="dot" data-tone="lap" data-pulse></span><span class="strong-t" style="font-weight:600;flex:1">{{ runningJob.name }}</span></div>
      <p class="p s">{{ [runningJob.projectName, lapKind(runningJob), t("laps.runningNow")].filter(Boolean).join(" · ") }}</p>
      <div class="row2"><button type="button" data-h="btn" data-cut="5" style="height:38px" @click="go('lap', { id: runningJob.id })">{{ t("laps.watchResult") }}</button></div>
    </section>
    <section v-if="rest.length" data-h="card" data-cut="6" style="padding:4px 6px">
      <div data-h="list">
        <button v-for="job in rest" :key="job.id" type="button" class="r" data-h="row" style="min-height:58px" :style="job.paused ? 'opacity:.7' : ''" @click="go('lap', { id: job.id })">
          <span class="mk" :class="job.kind === 'script' || job.paused ? 'faint-t' : ''"><Icon v-if="job.paused" name="pause" :size="15" /><Icon v-else-if="job.kind === 'script'" name="terminal" :size="15" /><AgentMark v-else :agent="agentOf(job)" :size="14" /></span>
          <span class="tx"><span class="nm">{{ job.name }}</span><span class="ln wr">{{ line(job) }}</span></span>
          <button v-if="job.paused" type="button" data-h="btn" data-cut="5" style="height:34px" :disabled="!canManage || job.held" @click.stop="resume(job)">{{ t("laps.resume") }}</button>
          <span v-else-if="end(job).text" style="display:flex;gap:6px;align-items:center"><span v-if="end(job).dot" data-h="dot" :data-tone="end(job).dot"></span><span class="mt" :class="end(job).cls">{{ end(job).text }}</span></span>
        </button>
      </div>
    </section>
    <p v-if="!jobs.length" class="p s" style="padding:14px 6px">{{ t("laps.none") }}</p>
    <p class="hint" style="padding:0 6px">{{ t("laps.hint") }}</p>
  </div>
</template>
