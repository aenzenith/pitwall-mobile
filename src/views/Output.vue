<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import Icon from "@pw/components/Icon.vue";
import Back from "../parts/Back.vue";
import { t } from "../lib/i18n";
import { ask, canManage, onEv, project, sign, toast } from "../lib/store";

const props = defineProps<{ keyName: string }>();
const p = computed(() => project(props.keyName));
const jobs = computed(() => (p.value?.commands ?? []).filter((c) => !c.askFirst && (c.status === "running" || c.status === "busy")));
const job = ref<string | null>(null);
const lines = ref<string[]>([]);
const onlyErrors = ref(false);
const box = ref<HTMLElement | null>(null);
const live = ref(false);

const KEEP = 400;
const ERROR = /error|exception|fail|✗|fatal|panic|\b[45]\d\d\b|unprocessable/i;
const kind = (line: string): string => (ERROR.test(line) ? "e" : /^\s*\d{2}:\d{2}:\d{2}\s*$/.test(line) ? "d" : /^\s*✓/.test(line) ? "g" : "");
const shown = computed(() => (onlyErrors.value ? lines.value.filter((line) => ERROR.test(line)) : lines.value));

const args = (): Record<string, unknown> => (job.value ? { project: props.keyName, job: job.value } : { project: props.keyName });

async function scroll(): Promise<void> {
  await nextTick();
  if (box.value) box.value.scrollTop = box.value.scrollHeight;
}

async function open(): Promise<void> {
  const tail = await ask<{ lines: string[] }>("output.tail", args());
  lines.value = tail?.lines ?? [];
  live.value = !!(await ask("output.sub", args()));
  await scroll();
}

function close(): void {
  if (live.value) void ask("output.unsub", args());
  live.value = false;
}

const stop = onEv("output", (data: { project: string; job?: string | null; lines: string[] }) => {
  if (data.project !== props.keyName || (data.job ?? null) !== job.value) return;
  lines.value = [...lines.value, ...data.lines].slice(-KEEP);
  void scroll();
});

onMounted(open);
onBeforeUnmount(() => {
  stop();
  close();
});
watch(job, async () => {
  lines.value = [];
  await open();
});
// The tab the user was on may stop: back to the server's own output.
watch(jobs, (now) => {
  if (job.value && !now.some((c) => c.id === job.value)) job.value = null;
});

async function toCard(): Promise<void> {
  const bad = lines.value.filter((line) => ERROR.test(line));
  if (!bad.length) return toast(t("output.noErrors"), "warn");
  const title = bad[bad.length - 1].replace(/^\s+/, "").slice(0, 80);
  const note = bad.slice(-6).map((line) => line.trim()).join("\n");
  const card = await sign("card.add", { project: props.keyName, title, note }, t("output.cardTitle", { name: p.value?.name ?? "" }), title);
  if (card) toast(t("output.cardDone"));
}
</script>

<template>
  <Back :title="t('output.title')" :sub="t('output.sub', { name: p?.name ?? '' })">
    <span v-if="live" class="chip run" data-h="card" data-tone="run" data-cut="4"><span data-h="dot" data-tone="run" data-pulse></span>{{ t("output.live") }}</span>
  </Back>
  <div class="body" style="gap:8px">
    <span v-if="jobs.length" data-h="seg" class="seg-wide" data-cut="5"><button type="button" :class="{ on: job === null }" :aria-pressed="job === null" @click="job = null">{{ t("output.server") }}</button><button v-for="c in jobs" :key="c.id" type="button" :class="{ on: job === c.id }" :aria-pressed="job === c.id" @click="job = c.id">{{ c.name }}</button></span>
    <div ref="box" class="scr live" data-h="screen" style="flex:1;font-size:11.5px;line-height:1.6"><div v-for="(l, i) in shown" :key="i" :class="kind(l)">{{ l || "\u200b" }}</div><div v-if="!shown.length" class="d">{{ t("output.empty") }}</div></div>
    <div class="row2" style="margin-bottom:12px"><button type="button" class="big" data-h="btn" data-cut="6" :class="{ on: onlyErrors }" :aria-pressed="onlyErrors" @click="onlyErrors = !onlyErrors"><Icon name="filter" :size="15" />{{ t("output.onlyErrors") }}</button><button type="button" class="big" data-h="btn" data-primary data-tone="claude" data-cut="6" :disabled="!canManage" @click="toCard"><Icon name="plus" :size="15" />{{ t("output.toCard") }}</button></div>
  </div>
</template>
