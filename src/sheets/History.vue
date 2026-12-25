<script setup lang="ts">
// A project's terminal history, as the desktop's history column lists it: its past Claude and Codex
// sessions, newest first. A tap opens one again in a tab (signed, the biometric prompt names the
// project and the session); one that runs outside Pitwall on the Mac is refused by the Mac.
import { computed, onMounted, ref, watch } from "vue";
import Icon from "@pw/components/Icon.vue";
import AgentMark from "@pw/components/AgentMark.vue";
import Sheet from "../parts/Sheet.vue";
import { agentName, ago } from "../lib/format";
import { t } from "../lib/i18n";
import { ask, canWrite, go, now, sign, view } from "../lib/store";
import { defaultProject, phoneGrid } from "../lib/term";
import type { HistoryRow } from "../lib/types";

const props = defineProps<{ project?: string | null }>();
const emit = defineEmits<{ (e: "close"): void }>();

const projects = computed(() => view.value?.projects ?? []);
const where = ref<string | null>(props.project ?? defaultProject());
const chosen = computed(() => projects.value.find((each) => each.key === where.value) ?? null);
const picking = ref(false);
const list = ref<HistoryRow[] | null>(null);
const busy = ref<string | null>(null);

async function load(): Promise<void> {
  list.value = null;
  if (!where.value) {
    list.value = [];
    return;
  }
  const key = where.value;
  const reply = await ask<{ sessions: HistoryRow[] }>("tab.history", { project: key });
  if (key === where.value) list.value = reply?.sessions ?? [];
}
onMounted(load);
watch(where, load);

const title = (row: HistoryRow): string => row.title?.trim() || t("term.hist.untitled");

async function resume(row: HistoryRow): Promise<void> {
  if (!chosen.value || !canWrite.value || busy.value) return;
  busy.value = row.session;
  const { cols, rows } = phoneGrid();
  const reply = await sign<{ tab: number }>("tab.resume", { project: chosen.value.key, session: row.session, cols, rows }, t("term.hist.bio"), `${chosen.value.name} · ${title(row)}`.slice(0, 90), "resume");
  busy.value = null;
  if (!reply) return;
  emit("close");
  go("tab", { id: reply.tab });
}
</script>

<template>
  <Sheet @close="emit('close')">
    <p class="h2">{{ t("term.hist.title") }}</p>
    <div class="pickhost" data-h="list" style="margin:0 -4px">
      <button type="button" class="r" data-h="row" style="min-height:44px" @click="picking = !picking">
        <span class="tx"><span class="nm" style="font-size:13.5px;font-weight:500">{{ t("term.new.where") }}</span></span>
        <span class="mt" style="color:var(--soft)">{{ chosen?.name ?? t("term.new.none") }}</span>
        <span class="chev"><Icon :name="picking ? 'chevron-down' : 'chevron'" :size="14" /></span>
      </button>
      <div v-if="picking" class="picklist" data-stretch>
        <button v-for="project in projects" :key="project.key" type="button" class="r" data-h="row" style="min-height:40px;padding-left:22px" @click="where = project.key; picking = false">
          <span class="tx"><span class="nm" style="font-size:13.5px;font-weight:500">{{ project.name }}</span></span>
          <span v-if="project.key === where" class="run-t" style="display:flex"><Icon name="check" :size="15" /></span>
        </button>
      </div>
    </div>

    <p v-if="list === null" class="p s" style="padding:6px 2px">{{ t("term.hist.reading") }}</p>
    <p v-else-if="!list.length" class="p s" style="padding:6px 2px">{{ t("term.hist.empty") }}</p>
    <div v-else class="histlist" data-h="list" data-stretch style="margin:0 -4px">
      <button v-for="row in list" :key="row.session" type="button" class="r" data-h="row" style="min-height:54px" :disabled="!canWrite || !!busy" @click="resume(row)">
        <span class="mk"><AgentMark :agent="row.agent" :size="15" /></span>
        <span class="tx">
          <span class="nm" style="font-size:14px;font-weight:500">{{ title(row) }}</span>
          <span class="ln">{{ agentName(row.agent) }}<template v-if="row.at"> · {{ ago(row.at, now) }}</template></span>
        </span>
        <span class="chev"><Icon name="chevron" :size="14" /></span>
      </button>
    </div>
    <p class="hint" style="margin:-2px 2px 0">{{ canWrite ? t("term.hist.hint") : t("term.hist.watchOnly") }}</p>
  </Sheet>
</template>
