<script setup lang="ts">
// What is left of the agents' limits, as the Mac last read them: one on the big dial, the one picked
// from the rows under it, and every account's windows. The dial's shadow is the week.
import { computed, ref } from "vue";
import AgentMark from "@pw/components/AgentMark.vue";
import Back from "../parts/Back.vue";
import { agentName, ago, percent, when } from "../lib/format";
import { t } from "../lib/i18n";
import { now, view } from "../lib/store";
import type { FuelRow } from "../lib/types";

const rows = computed(() => view.value?.fuel ?? []);
const AGENTS = ["claude", "codex", "antigravity"] as const;
const groups = computed(() => AGENTS.map((agent) => ({ agent, rows: rows.value.filter((row) => row.agent === agent) })).filter((group) => group.rows.length));
const readAt = computed(() => Math.max(0, ...rows.value.map((row) => row.read ?? 0)));
const readOf = (list: FuelRow[]): number => Math.max(0, ...list.map((row) => row.read ?? 0));
const left = (used: number): number => Math.max(0, Math.min(100, Math.round(100 - used)));

const known = computed(() => groups.value.flatMap((group) => group.rows).filter((row) => row.session != null || row.week != null));
const keyOf = (row: FuelRow): string => `${row.agent}|${row.account}`;
const picked = ref<string | null>(null);
const main = computed(() => known.value.find((row) => keyOf(row) === picked.value) ?? known.value[0] ?? null);
const big = computed(() => {
  const row = main.value;
  if (!row) return null;
  const session = row.session != null;
  const others = known.value.filter((each) => each.agent === row.agent).length > 1;
  const at = session ? row.sessionRefill : row.weekRefill;
  return {
    row,
    left: left((session ? row.session : row.week)!),
    ghost: session && row.week != null ? left(row.week) : undefined,
    title: others && row.account ? `${agentName(row.agent)}, ${row.account}` : agentName(row.agent),
    line: at ? t(session ? "night.sessionRefill" : "night.weekRefill", { at: when(at) }) : t(session ? "night.sessionFull" : "night.weekFull"),
  };
});
const windows = (row: FuelRow): { label: string; left: number; at: number | null }[] => [
  ...(row.session != null ? [{ label: t("fuel.session"), left: left(row.session), at: row.sessionRefill }] : []),
  ...(row.week != null ? [{ label: t("fuel.week"), left: left(row.week), at: row.weekRefill }] : []),
];
</script>

<template>
  <Back :title="t('fuel.title')" :sub="readAt ? t('fuel.read', { ago: ago(readAt, now) }) : ''" />
  <div class="body scroll lists">
    <section v-if="big" class="fb" data-h="pane" data-cut="16 5 16 5">
      <div class="dd"><span class="dial" data-h="dial" :data-v="big.left" :data-ghost="big.ghost" :data-tone="big.row.agent"></span><div><AgentMark :agent="big.row.agent" :size="20" /><b>{{ percent(big.left) }}</b><em>{{ t("night.leftWord") }}</em></div></div>
      <h2 class="h2">{{ big.title }}</h2>
      <p class="p">{{ big.line }}</p>
    </section>
    <template v-for="group in groups" :key="group.agent">
      <h2 class="gh">{{ agentName(group.agent) }}<small v-if="group.agent === 'codex'">{{ t("fuel.lastRequest", { ago: ago(readOf(group.rows), now) }) }}</small></h2>
      <button v-for="(row, i) in group.rows" :key="row.account + i" type="button" class="fr" data-h="card" data-cut="8" data-press :data-tone="main === row ? group.agent : undefined" :aria-pressed="main === row" @click="picked = keyOf(row)">
        <strong v-if="row.account">{{ row.account }}</strong>
        <span v-for="w in windows(row)" :key="w.label" class="fw"><span>{{ w.label }}</span><b>{{ t("night.leftOf", { pct: percent(w.left) }) }}</b><span data-h="bar" data-max="100" :data-v="w.left" :data-tone="group.agent"></span><em v-if="w.at">{{ t("fuel.refills", { at: when(w.at) }) }}</em></span>
        <em v-if="!windows(row).length">{{ t("fuel.none") }}</em>
      </button>
    </template>
    <p v-if="!rows.length" class="p" style="padding:14px 6px">{{ t(view ? "fuel.none" : "common.loading") }}</p>
    <p class="hint last">{{ t("fuel.hint") }}</p>
  </div>
</template>
