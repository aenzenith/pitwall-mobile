<script setup lang="ts">
import { computed, ref } from "vue";
import Icon from "@pw/components/Icon.vue";
import AgentMark from "@pw/components/AgentMark.vue";
import Sheet from "../parts/Sheet.vue";
import { t } from "../lib/i18n";
import { go, hello, sign, view } from "../lib/store";
import { defaultProject, phoneGrid } from "../lib/term";
import type { TabKind } from "../lib/types";

const emit = defineEmits<{ (e: "close"): void; (e: "history", project: string | null): void }>();

type Pick = "claude" | "codex" | "antigravity" | "shell";
const pick = ref<Pick>("claude");
const chat = ref(false);
const picking = ref(false);
const busy = ref(false);

const projects = computed(() => view.value?.projects ?? []);
const where = ref<string | null>(defaultProject());
const chosen = computed(() => projects.value.find((each) => each.key === where.value) ?? null);

/** Antigravity is offered only once the Mac says it has it on, and its chat once the Mac says it has one. */
const antigravity = computed(() => !!hello.value?.agents?.includes("antigravity"));
const chats = computed(() => pick.value !== "shell" && (pick.value !== "antigravity" || !!hello.value?.chats?.includes("antigravity")));
const kind = computed<TabKind>(() => (pick.value === "shell" || !chat.value || !chats.value ? pick.value : pick.value === "claude" ? "chat" : `${pick.value}-chat`));
const tone = computed(() => (pick.value === "shell" ? undefined : pick.value));

async function open(): Promise<void> {
  if (!chosen.value || busy.value) return;
  busy.value = true;
  const { cols, rows } = phoneGrid();
  const reply = await sign<{ tab: number }>("tab.new", { project: chosen.value.key, kind: kind.value, cols, rows }, t("term.new.bio"), `${chosen.value.name} · ${t(`term.new.pick.${pick.value}`)}`);
  busy.value = false;
  if (!reply) return;
  emit("close");
  go("tab", { id: reply.tab });
}
</script>

<template>
  <Sheet @close="emit('close')">
    <p class="h2">{{ t("term.new.title") }}</p>
    <span data-h="seg" class="seg-wide" data-cut="5">
      <button type="button" :class="{ on: pick === 'claude' }" :aria-pressed="pick === 'claude'" @click="pick = 'claude'"><AgentMark agent="claude" :size="13" />Claude</button>
      <button type="button" :class="{ on: pick === 'codex' }" :aria-pressed="pick === 'codex'" @click="pick = 'codex'"><AgentMark agent="codex" :size="13" />Codex</button>
      <button v-if="antigravity" type="button" :class="{ on: pick === 'antigravity' }" :aria-pressed="pick === 'antigravity'" @click="pick = 'antigravity'"><AgentMark agent="antigravity" :size="13" />Antigravity</button>
      <button v-if="hello?.shells" type="button" :class="{ on: pick === 'shell' }" :aria-pressed="pick === 'shell'" @click="pick = 'shell'"><Icon name="terminal" :size="14" />{{ t("term.kind.shell") }}</button>
    </span>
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
      <label v-if="chats" class="r" data-h="row" style="min-height:44px">
        <span class="tx"><span class="nm" style="font-size:13.5px;font-weight:500">{{ t("term.new.chat") }}</span></span>
        <input v-model="chat" type="checkbox" role="switch" data-h="switch" />
      </label>
    </div>
    <button type="button" class="r" data-h="row" style="min-height:44px;margin:0 -4px;width:calc(100% + 8px)" @click="emit('history', where)">
      <span class="faint-t" style="display:flex"><Icon name="clock" :size="16" /></span>
      <span class="tx"><span class="nm" style="font-size:13.5px;font-weight:500">{{ t("term.hist.link") }}</span></span>
      <span class="chev"><Icon name="chevron" :size="14" /></span>
    </button>
    <button type="button" class="big wide" data-h="btn" data-primary :data-tone="tone" data-cut="6" :disabled="!chosen || busy" @click="open"><Icon name="shield" :size="17" />{{ t("term.new.go") }}</button>
    <p class="hint" style="margin:-2px 2px 0">{{ t("term.new.hint") }}</p>
  </Sheet>
</template>
