<script setup lang="ts">
// The update's sheet: its download, Android's one-time permission, the checked file ready to
// install, and what stopped it. Closing it during a download leaves the download going (Home's
// strip and Settings show it); only Cancel stops it.
import { computed } from "vue";
import Icon from "@pw/components/Icon.vue";
import Spinner from "@pw/components/Spinner.vue";
import Sheet from "./Sheet.vue";
import { t } from "../lib/i18n";
import { cancel, close, install, mb, megabytes, openPermission, start, update } from "../lib/update";

const version = computed(() => update.latest?.version ?? "");
const size = computed(() => megabytes(update.latest?.size ?? 0));
const pct = computed(() => (update.latest?.size ? Math.min(100, Math.round((update.got / update.latest.size) * 100)) : 0));

/** An error's words: GitHub out of reach, a file that isn't the one published, one signed with
 *  another key, no room, or Android that didn't install it. */
const fault = computed(() => {
  const code = update.error ?? "installer";
  if (code === "network" || code === "notFound") return { icon: "wifi-off", tone: "warn-t", title: t("update.err.netTitle"), body: t("update.err.net"), again: true };
  if (code === "signer") return { icon: "shield", tone: "bad-t", title: t("update.err.title"), body: t("update.err.signer"), again: false };
  if (code === "hash" || code === "tooBig" || code === "package") return { icon: "shield", tone: "bad-t", title: t("update.err.title"), body: t("update.err.hash"), again: true };
  if (code === "space") return { icon: "download", tone: "warn-t", title: t("update.err.spaceTitle"), body: t("update.err.space", { size: size.value }), again: true };
  return { icon: "download", tone: "warn-t", title: t("update.err.installerTitle"), body: t("update.err.installer"), again: true };
});

function again(): void {
  update.error = null;
  update.phase = "available";
  void start();
}
</script>

<template>
  <Sheet @close="close">
    <template v-if="update.phase === 'getting'">
      <p class="h2">{{ t("update.getting", { version }) }}</p>
      <div class="fuelrow" style="grid-template-columns:1fr auto"><span data-h="bar" data-max="100" :data-v="pct" data-tone="run"></span><span class="v mono">{{ mb(update.got) }} / {{ size }}</span></div>
      <p class="p s">{{ t("update.gettingHint") }}</p>
      <button type="button" class="big wide" data-h="btn" data-cut="6" @click="cancel">{{ t("update.cancel") }}</button>
    </template>

    <template v-else-if="update.phase === 'perm'">
      <div style="display:flex;gap:12px;align-items:center"><span class="warn-t"><Icon name="shield" :size="26" /></span><p class="h2">{{ t("update.permTitle") }}</p></div>
      <p class="p s">{{ t("update.perm") }}</p>
      <div class="row2"><button type="button" class="big" data-h="btn" data-cut="6" @click="close">{{ t("update.notNow") }}</button><button type="button" class="big" data-h="btn" data-primary data-cut="6" @click="openPermission"><Icon name="settings" :size="17" />{{ t("update.permOpen") }}</button></div>
    </template>

    <template v-else-if="update.phase === 'ready' || update.phase === 'installing'">
      <div style="display:flex;gap:12px;align-items:center"><span class="run-t"><Icon name="check" :size="26" /></span><div><p class="h2">{{ t("update.ready", { version }) }}</p><p class="hint" style="margin-top:3px">{{ t("update.readyMeta", { size }) }}</p></div></div>
      <p class="p s">{{ t("update.readyHint") }}</p>
      <button type="button" class="big wide" data-h="btn" data-primary data-cut="6" :disabled="update.phase === 'installing'" @click="install"><Spinner v-if="update.phase === 'installing'" :size="16" />{{ update.phase === "installing" ? t("update.installing") : t("update.install") }}</button>
    </template>

    <template v-else-if="update.phase === 'error'">
      <div style="display:flex;gap:12px;align-items:center"><span :class="fault.tone"><Icon :name="fault.icon as any" :size="26" /></span><p class="h2">{{ fault.title }}</p></div>
      <p class="p s">{{ fault.body }}</p>
      <div v-if="fault.again" class="row2"><button type="button" class="big" data-h="btn" data-cut="6" @click="close">{{ t("update.close") }}</button><button type="button" class="big" data-h="btn" data-primary data-cut="6" @click="again"><Icon name="restart" :size="17" />{{ t("update.again") }}</button></div>
      <button v-else type="button" class="big wide" data-h="btn" data-cut="6" @click="close">{{ t("update.close") }}</button>
    </template>
  </Sheet>
</template>
