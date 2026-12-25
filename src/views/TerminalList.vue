<script setup lang="ts">
import { computed, ref } from "vue";
import Icon from "@pw/components/Icon.vue";
import AgentMark from "@pw/components/AgentMark.vue";
import { t } from "../lib/i18n";
import { canWrite, go, terminalRight, view } from "../lib/store";
import { agentName, agentOf, asks, isChat, kindName } from "../lib/term";
import type { TabRow } from "../lib/types";
import NewTab from "../sheets/NewTab.vue";
import History from "../sheets/History.vue";

const newTab = ref(false);
// The history sheet: false = closed, else the project it opens on (null = the default one).
const hist = ref<string | null | false>(false);
function openHistory(project: string | null): void {
  newTab.value = false;
  hist.value = project;
}

const tabs = computed(() => view.value?.tabs ?? []);
// A project whose agent waits comes first; the rest keep the Mac's order.
const groups = computed(() => {
  const list = (view.value?.projects ?? []).map((project) => ({ key: project.key, name: project.name, tabs: tabs.value.filter((tab) => tab.project === project.key) }));
  for (const tab of tabs.value) if (!list.some((group) => group.key === tab.project)) list.push({ key: tab.project, name: tab.projectName, tabs: tabs.value.filter((each) => each.project === tab.project) });
  return list
    .filter((group) => group.tabs.length)
    .map((group, at) => ({ ...group, at }))
    .sort((a, b) => Number(b.tabs.some(asks)) - Number(a.tabs.some(asks)) || a.at - b.at);
});

function line(tab: TabRow): string {
  const parts = [agentName(tab.kind), kindName(tab.kind)];
  if (tab.kind === "shell") parts.splice(0, 2, t("term.kind.shell"));
  if (tab.byPhone) parts.push(t("term.row.byPhone"));
  else if (tab.resting) parts.push(t("term.state.resting"));
  else if (tab.state) parts.push(t(`term.state.${tab.state}`));
  else if (tab.kind === "shell") parts.push(t("term.state.idle"));
  return parts.join(" · ");
}
const hot = (tab: TabRow) => (tab.state === "permission" || tab.state === "asking" || tab.state === "working") && !tab.resting;
const tone = (tab: TabRow) => (hot(tab) ? `${agentOf(tab.kind) ?? "claude"}-t` : "");
</script>

<template>
  <div class="top">
    <div class="grow"><h1 class="ttl">{{ t("nav.terminal") }}</h1><div class="sub">{{ terminalRight === "off" ? t("term.off.sub") : t("term.group.n", { n: tabs.length }) }}</div></div>
    <button v-if="terminalRight !== 'off'" type="button" data-h="btn" data-cut="5" style="height:40px;padding:0 12px" :aria-label="t('term.hist.aria')" @click="openHistory(null)"><Icon name="clock" :size="16" />{{ t("term.hist.btn") }}</button>
    <button v-if="canWrite" type="button" data-h="btn" data-primary data-cut="5" style="height:40px;padding:0 14px" :aria-label="t('term.new.aria')" @click="newTab = true"><Icon name="plus" :size="16" />{{ t("term.new.btn") }}</button>
  </div>

  <div v-if="terminalRight === 'off'" class="center">
    <span class="faint-t"><Icon name="terminal" :size="44" /></span>
    <div class="ttl" style="font-size:calc(var(--fs)*20px)">{{ t("term.off.title") }}</div>
    <p class="p">{{ t("term.off.p") }}</p>
    <p class="hint">{{ t("term.off.hint") }}</p>
  </div>

  <div v-else-if="!view" class="center"><p class="p">{{ t("common.loading") }}</p></div>

  <div v-else-if="!tabs.length" class="center">
    <span class="faint-t"><Icon name="terminal" :size="44" /></span>
    <div class="ttl" style="font-size:calc(var(--fs)*20px)">{{ t("term.empty.title") }}</div>
    <p class="p">{{ t(canWrite ? "term.empty.p.write" : "term.empty.p") }}</p>
  </div>

  <div v-else class="body" style="overflow-y:auto">
    <template v-for="group in groups" :key="group.key">
      <div class="lbl"><span>{{ group.name }}</span><b>{{ t("term.group.n", { n: group.tabs.length }) }}</b></div>
      <section data-h="card" data-cut="6" style="padding:4px 6px;flex:none">
        <div data-h="list">
          <button v-for="tab in group.tabs" :key="tab.id" type="button" class="r" data-h="row" style="min-height:56px" @click="go('tab', { id: tab.id })">
            <span class="mk"><AgentMark v-if="agentOf(tab.kind)" :agent="agentOf(tab.kind)!" :size="15" /><span v-else class="faint-t"><Icon name="terminal" :size="16" /></span></span>
            <span class="tx">
              <span class="nm" style="display:flex;gap:6px;align-items:center"><span style="overflow:hidden;text-overflow:ellipsis">{{ tab.name }}</span><span v-if="isChat(tab.kind)" class="faint-t" style="display:flex;flex:none"><Icon name="chat" :size="13" /></span></span>
              <span class="ln" :class="tone(tab)">{{ line(tab) }}<template v-if="tab.state === 'permission' && tab.tool"> · <span lang="en">{{ tab.tool }}</span></template></span>
            </span>
            <span v-if="tab.byPhone" class="warn-t" style="display:flex" :title="t('term.row.byPhoneTip')"><Icon name="phone" :size="15" /></span>
            <span v-else-if="tab.pinned" class="faint-t" style="display:flex" :title="t('term.row.pinned')"><Icon name="pin" :size="14" /></span>
            <span v-else class="chev"><Icon name="chevron" :size="14" /></span>
          </button>
        </div>
      </section>
    </template>
    <p class="hint" style="padding:0 6px">{{ t("term.list.hint") }}</p>
  </div>

  <NewTab v-if="newTab" @close="newTab = false" @history="openHistory" />
  <History v-if="hist !== false" :project="hist" @close="hist = false" />
</template>
