<script setup lang="ts">
// Ayarlar › Bildirimler: the push service that wakes this phone, the events it is woken for and
// the project names on the lock screen (`lib/push.ts`). Each change the Mac hears is signed.
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import Icon from "@pw/components/Icon.vue";
import Sheet from "./Sheet.vue";
import { t } from "../lib/i18n";
import { DEFAULT_EVENTS, GROUPS, pushNames, pushOff, pushOn, pushSend, pushState, type PushState } from "../lib/push";
import { fail, hello, view } from "../lib/store";

const state = ref<PushState | null>(null);
const busy = ref(false);
const picking = ref(false);
// The events picked here, until the Mac was told.
const draft = ref<string[] | null>(null);

const mac = computed(() => view.value?.notices ?? null);
const distributors = computed(() => state.value?.distributors ?? []);
const on = computed(() => !!state.value?.registered);
const picked = computed(() => distributors.value.find((each) => each.id === state.value?.picked) ?? null);
// A Mac before the canvases, or before the night shift, knows no such event, and turns down a list
// that names it.
const knows = (box: string) => (box === "canvas" ? !!hello.value?.canvases : box === "night" ? !!hello.value?.night : true);
const groups = computed(() => GROUPS.filter((each) => each.boxes.every(knows)));
const events = computed(() => (draft.value ?? (mac.value?.wake ? mac.value.events : DEFAULT_EVENTS)).filter(knows));
const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((each) => b.includes(each));
// The Mac lacks the address, holds an older one or other events, or still holds one this phone no
// longer has (turned off while the Mac was out of reach). A Mac before notices says nothing.
const behind = computed(() => {
  if (!mac.value) return false;
  if (!on.value) return mac.value.wake;
  return !!state.value?.unsent || !mac.value.wake || !same(events.value, mac.value.events);
});

const status = computed(() => {
  if (behind.value) return { text: t("push.unsent"), tone: "warn-t" };
  if (!on.value) return null;
  return { text: t("push.running", { name: picked.value?.name ?? "UnifiedPush" }), tone: "run-t" };
});

const note = computed(() => {
  if (state.value?.permission === "denied") return t("push.denied");
  if (state.value?.failed) return t("push.failed");
  return t("push.onHint");
});

async function load(): Promise<void> {
  try {
    state.value = await pushState();
  } catch {
    state.value = null;
  }
}

function onVisible(): void {
  if (document.visibilityState === "visible") void load();
}
onMounted(() => {
  void load();
  document.addEventListener("visibilitychange", onVisible);
});
onBeforeUnmount(() => document.removeEventListener("visibilitychange", onVisible));
// A Mac that heard the change: the draft is its now.
watch(mac, (now) => {
  if (draft.value && now?.wake && same(draft.value, now.events)) draft.value = null;
});

async function run(task: () => Promise<unknown>, scope: string): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  try {
    await task();
  } catch (error) {
    fail(error, scope);
  } finally {
    busy.value = false;
    await load();
  }
}

function start(id: string): void {
  picking.value = false;
  // The system asks first whether Pitwall may show notifications (Android 13 on).
  void run(() => pushOn(id, [...events.value], t("push.sign")), "push");
}

function toggle(event: Event): void {
  const box = event.target as HTMLInputElement;
  // The switch shows what is, not what was asked: it moves once the state says so.
  box.checked = on.value;
  if (busy.value) return;
  if (on.value) {
    void run(() => pushOff(t("push.sign")), "push");
    return;
  }
  const list = distributors.value;
  if (list.length === 1) start(list[0].id);
  else if (picked.value) start(picked.value.id);
  else picking.value = true;
}

const ticked = (boxes: readonly string[]) => boxes.every((each) => events.value.includes(each));
function tick(boxes: readonly string[]): void {
  if (busy.value) return;
  const next = ticked(boxes) ? events.value.filter((each) => !boxes.includes(each)) : [...events.value, ...boxes.filter((each) => !events.value.includes(each))];
  draft.value = next;
}

function send(): void {
  void run(() => (on.value ? pushSend([...events.value], t("push.sign")) : pushOff(t("push.sign"))), "push");
}

function names(event: Event): void {
  const box = event.target as HTMLInputElement;
  const want = box.checked;
  box.checked = !!state.value?.names;
  void run(() => pushNames(want, t("push.sign")), "names");
}
</script>

<template>
  <template v-if="state?.available">
    <div class="lbl"><span>{{ t("push.title") }}</span><b v-if="status" :class="status.tone">{{ status.text }}</b></div>
    <section data-h="card" data-cut="6" style="padding:2px 6px">
      <p v-if="!distributors.length" class="hint" style="padding:10px 10px 10px">{{ t("push.none") }}</p>
      <div v-else data-h="list">
        <label class="r" data-h="row" style="min-height:52px">
          <span class="tx"><span class="nm" style="font-size:calc(var(--fs)*13.5px)">{{ t("push.on") }}</span><span class="ln" style="white-space:normal">{{ note }}</span></span>
          <input type="checkbox" role="switch" data-h="switch" :checked="on" :disabled="busy" @change="toggle" />
        </label>
        <template v-if="on">
          <div v-for="group in groups" :key="group.key" class="opt" data-h="row" data-press style="min-height:40px" @click="tick(group.boxes)"><span data-h="check" :aria-checked="ticked(group.boxes)"></span>{{ t(`push.group.${group.key}`) }}</div>
          <label class="r" data-h="row" style="min-height:52px">
            <span class="tx"><span class="nm" style="font-size:calc(var(--fs)*13.5px)">{{ t("push.names") }}</span><span class="ln" style="white-space:normal">{{ state.names && mac && !mac.names ? t("push.namesMac") : t("push.namesHint") }}</span></span>
            <input type="checkbox" role="switch" data-h="switch" :checked="!!state.names" :disabled="busy" @change="names" />
          </label>
        </template>
      </div>
      <div v-if="behind" style="padding:4px 4px 8px">
        <button type="button" class="wide" data-h="btn" data-primary data-cut="5" style="height:40px" :disabled="busy" @click="send"><Icon name="shield" :size="15" />{{ t("push.send") }}</button>
      </div>
    </section>
  </template>

  <Sheet v-if="picking" @close="picking = false">
    <p class="h2">{{ t("push.pick") }}</p>
    <div data-h="list" data-stretch style="margin:0 -4px;max-height:55vh;overflow-y:auto">
      <button v-for="each in distributors" :key="each.id" type="button" class="opt" data-h="row" @click="start(each.id)"><span data-h="check" :aria-checked="each.id === state?.picked"></span>{{ each.name }}</button>
    </div>
  </Sheet>
</template>
