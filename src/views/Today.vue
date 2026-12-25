<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import Back from "../parts/Back.vue";
import { count, span } from "../lib/format";
import { lang, t } from "../lib/i18n";
import { ask } from "../lib/store";

type Row = { project: string; agent: string; work: number; wait: number; turns: number; tokens: number; cost: number };
const rows = ref<Row[]>([]);
onMounted(async () => {
  const reply = await ask<{ rows: Row[] }>("day.get");
  if (reply) rows.value = reply.rows;
});

// The day's rows count minutes worked and waited.
const sum = (key: "work" | "wait" | "tokens" | "cost"): number => rows.value.reduce((total, row) => total + row[key], 0);
const projects = computed(() => {
  const by = new Map<string, { project: string; work: number; tokens: number; agent: string }>();
  for (const row of rows.value) {
    const one = by.get(row.project) ?? { project: row.project, work: 0, tokens: 0, agent: row.agent };
    one.work += row.work;
    one.tokens += row.tokens;
    by.set(row.project, one);
  }
  return [...by.values()].sort((a, b) => b.work - a.work);
});
const most = computed(() => Math.max(1, ...projects.value.map((p) => p.work)));
const date = computed(() => new Date().toLocaleDateString(lang.value, { day: "numeric", month: "long", weekday: "long" }));
</script>

<template>
  <Back :title="t('today.title')" :sub="date" />
  <div class="body scroll">
    <section data-h="card" data-cut="6" class="pad" style="display:grid;grid-template-columns:1fr 1fr;gap:12px 10px">
      <div><div class="hint">{{ t("today.work") }}</div><div class="strong-t" style="font-size:calc(var(--fs)*21px);font-weight:600">{{ span(sum("work") * 60000) }}</div></div>
      <div><div class="hint">{{ t("today.wait") }}</div><div class="strong-t" style="font-size:calc(var(--fs)*21px);font-weight:600">{{ span(sum("wait") * 60000) }}</div></div>
      <div><div class="hint">{{ t("today.tokens") }}</div><div class="strong-t" style="font-size:calc(var(--fs)*21px);font-weight:600">{{ count(sum("tokens")) }}</div></div>
      <div><div class="hint">{{ t("today.cost") }}</div><div class="strong-t" style="font-size:calc(var(--fs)*21px);font-weight:600">≈ {{ Math.round(sum("cost")) }} $</div></div>
    </section>
    <template v-if="projects.length">
      <div class="lbl"><span>{{ t("today.projects") }}</span><b>{{ t("today.projectsHead") }}</b></div>
      <section data-h="card" data-cut="6" style="padding:2px 6px">
        <div data-h="list">
          <div v-for="p in projects" :key="p.project" class="r" data-h="row" style="min-height:52px;flex-wrap:wrap;row-gap:4px">
            <span class="tx"><span class="nm" style="font-size:calc(var(--fs)*13.5px)">{{ p.project }}</span></span><span class="mt">{{ span(p.work * 60000) }} · {{ count(p.tokens) }}</span>
            <span data-h="bar" data-max="100" :data-v="Math.round((p.work / most) * 100)" :data-tone="p.agent" style="flex-basis:100%;height:4px"></span>
          </div>
        </div>
      </section>
    </template>
    <p v-else class="p s" style="padding:14px 6px">{{ t("today.none") }}</p>
  </div>
</template>
