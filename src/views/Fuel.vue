<script setup lang="ts">
import { computed } from "vue";
import AgentMark from "@pw/components/AgentMark.vue";
import Back from "../parts/Back.vue";
import { agentName, ago, percent, when } from "../lib/format";
import { t } from "../lib/i18n";
import { now, view } from "../lib/store";
import type { FuelRow } from "../lib/types";

const rows = computed(() => view.value?.fuel ?? []);
const of = (agent: string): FuelRow[] => rows.value.filter((row) => row.agent === agent);
const read = computed(() => Math.max(0, ...rows.value.map((row) => row.read ?? 0)));
const readOf = (agent: string): number => Math.max(0, ...of(agent).map((row) => row.read ?? 0));
const pct = (n: number): number => Math.round(n);
</script>

<template>
  <Back :title="t('fuel.title')" :sub="read ? t('fuel.read', { ago: ago(read, now) }) : ''" />
  <div class="body scroll">
    <template v-for="agent in (['claude', 'codex', 'antigravity'] as const)" :key="agent">
      <template v-if="of(agent).length">
        <div class="lbl"><span style="display:flex;gap:7px;align-items:center"><AgentMark :agent="agent" :size="12" />{{ agentName(agent) }}</span><b v-if="agent === 'codex'">{{ t("fuel.lastRequest", { ago: ago(readOf(agent), now) }) }}</b></div>
        <section v-for="(row, i) in of(agent)" :key="row.account + i" data-h="card" :data-tone="i === 0 ? agent : undefined" data-cut="6" class="pad col" style="gap:4px">
          <span v-if="row.account" class="strong-t" style="font-weight:600">{{ row.account }}</span>
          <div v-if="row.session != null" class="fuelrow"><span class="who">{{ t("fuel.session") }}</span><span data-h="bar" data-max="100" :data-v="pct(row.session)" :data-tone="agent"></span><span class="v">{{ percent(row.session) }}</span><span v-if="row.sessionRefill" class="w">{{ t("fuel.refills", { at: when(row.sessionRefill) }) }}</span></div>
          <div v-if="row.week != null" class="fuelrow"><span class="who">{{ t("fuel.week") }}</span><span data-h="bar" data-max="100" :data-v="pct(row.week)" :data-tone="agent"></span><span class="v">{{ percent(row.week) }}</span><span v-if="row.weekRefill" class="w">{{ t("fuel.refills", { at: when(row.weekRefill) }) }}</span></div>
        </section>
      </template>
    </template>
    <p v-if="!rows.length" class="p s" style="padding:14px 6px">{{ t(view ? "fuel.none" : "common.loading") }}</p>
    <p class="hint" style="padding:0 6px">{{ t("fuel.hint") }}</p>
  </div>
</template>
