<script setup lang="ts">
import { computed, ref } from "vue";
import Icon from "@pw/components/Icon.vue";
import Back from "../parts/Back.vue";
import Confirm from "../parts/Confirm.vue";
import Sheet from "../parts/Sheet.vue";
import Notices from "../parts/Notices.vue";
import { forget } from "../lib/mac";
import { LANGUAGES, lang, pick, userLang } from "../lib/i18n";
import { t } from "../lib/i18n";
import { boot, fail, goRoot, hello, link, lockAfter, pickLockAfter } from "../lib/store";
import { version } from "../../package.json";
import { percent, when } from "../lib/format";
import { left, size, still, tap, theme, type Size, type Theme } from "../lib/comfort";
import { auto, check, megabytes, newer, setAuto, start, update } from "../lib/update";

const forgetting = ref(false);
const THEMES: Theme[] = ["dark", "light", "system"];
const SIZES: Size[] = ["normal", "large", "larger"];

/** The App row: a newer release and where its update stands, else the version here and its last check. */
const app = computed(() => {
  const here = update.installed?.name ?? version;
  if (update.phase === "checking") return { icon: "restart", tone: "faint-t", title: t("update.checking"), line: t("update.here", { version: here }), take: false };
  if (newer.value && update.latest) {
    const pct = update.latest.size ? Math.min(100, Math.round((update.got / update.latest.size) * 100)) : 0;
    const line =
      update.phase === "getting" ? t("update.lineGetting", { pct: percent(pct) })
      : update.phase === "perm" ? t("update.linePerm")
      : update.phase === "ready" || update.phase === "installing" ? t("update.lineReady")
      : t("update.lineAvailable", { version: here, size: megabytes(update.latest.size) });
    return { icon: "download", tone: "run-t", title: t("update.title", { version: update.latest.version }), line, take: true };
  }
  if (update.unreached) return { icon: "wifi-off", tone: "warn-t", title: t("update.installed", { version: here }), line: t("update.unreached"), take: false };
  if (update.checked) return { icon: "check", tone: "run-t", title: t("update.current", { version: here }), line: t("update.checkedAt", { when: when(update.checked) }), take: false };
  return { icon: "download", tone: "faint-t", title: t("update.installed", { version: here }), line: t("update.never"), take: false };
});
const picking = ref(false);
const busy = ref(false);

const lan = (via: string | null): boolean => !via || !/^(100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|fd7a:115c:a1e0)/.test(via);
const minutes = (value: number | null | undefined): string => (value == null ? t("settings.unlimited") : t("settings.minutes", { n: value }));

async function unpair(): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  try {
    // One native operation: it signs a single `unpair` while the Mac is reachable (a Mac out of
    // reach is let go of all the same), and a dismissed prompt stops it with nothing removed.
    await forget();
  } catch (error) {
    busy.value = false;
    forgetting.value = false;
    fail(error);
    return;
  }
  busy.value = false;
  goRoot("home");
  await boot();
}
</script>

<template>
  <Back :title="t('settings.title')" />
  <div class="body scroll" style="gap:8px">
    <section data-h="card" data-cut="6" class="pad">
      <div style="display:flex;align-items:center;gap:10px"><span class="faint-t"><Icon name="monitor" :size="20" /></span><div style="flex:1;min-width:0"><div class="strong-t" style="font-weight:600">{{ link.mac }}</div><div class="hint">{{ link.status === "up" ? t("settings.up") : t("settings.down") }}</div></div><span class="col" style="gap:4px;align-items:flex-end"><span class="chip" style="height:24px;color:var(--strong)" data-h="card" data-cut="3">{{ t(`level.${hello?.level ?? "watch"}`) }}</span><span class="chip" style="height:24px;color:var(--strong)" data-h="card" data-cut="3"><Icon name="terminal" :size="13" />{{ t(`right.${hello?.terminal ?? "off"}`) }}</span></span></div>
    </section>
    <div class="lbl"><span>{{ t("night.comfort") }}</span></div>
    <section data-h="card" data-cut="6" style="padding:2px 6px">
      <div data-h="list">
        <div class="r stk" data-h="row"><span class="nm">{{ t("night.theme") }}</span><span data-h="seg" class="seg-wide" data-cut="5" role="group" :aria-label="t('night.theme')"><button v-for="each in THEMES" :key="each" type="button" :class="{ on: theme === each }" :aria-pressed="theme === each" @click="theme = each">{{ t(`night.theme.${each}`) }}</button></span></div>
        <div class="r stk" data-h="row"><span class="nm">{{ t("night.size") }}</span><span data-h="seg" class="seg-wide" data-cut="5" role="group" :aria-label="t('night.size')"><button v-for="each in SIZES" :key="each" type="button" :class="{ on: size === each }" :aria-pressed="size === each" @click="size = each">{{ t(`night.size.${each}`) }}</button></span></div>
        <label class="r" data-h="row"><span class="tx"><span class="nm">{{ t("night.still") }}</span><span class="ln wr">{{ t("night.stillHint") }}</span></span><input v-model="still" type="checkbox" role="switch" data-h="switch" /></label>
        <label class="r" data-h="row"><span class="tx"><span class="nm">{{ t("night.leftHand") }}</span><span class="ln wr">{{ t("night.leftHint") }}</span></span><input v-model="left" type="checkbox" role="switch" data-h="switch" /></label>
        <label class="r" data-h="row"><span class="tx"><span class="nm">{{ t("night.tap") }}</span><span class="ln wr">{{ t("night.tapHint") }}</span></span><input v-model="tap" type="checkbox" role="switch" data-h="switch" /></label>
      </div>
    </section>
    <div class="lbl"><span>{{ t("settings.connection") }}</span></div>
    <section data-h="card" data-cut="6" style="padding:2px 6px">
      <div data-h="list">
        <div class="r" data-h="row" style="min-height:46px"><span class="mk"><span data-h="dot" :data-tone="link.status === 'up' ? 'run' : 'off'"></span></span><span class="tx"><span class="nm" style="font-size:calc(var(--fs)*13.5px)">{{ lan(link.via) ? t("conn.lan") : t("conn.tail") }}</span><span class="ln mono">{{ link.via ?? "—" }}</span></span></div>
      </div>
    </section>
    <div class="lbl"><span>{{ t("settings.security") }}</span></div>
    <section data-h="card" data-cut="6" style="padding:2px 6px">
      <div data-h="list">
        <div class="r stk" data-h="row"><span class="nm">{{ t("settings.lockAfter") }}</span><span data-h="seg" class="seg-wide" data-cut="5"><button v-for="seconds in [0, 60, 300]" :key="seconds" type="button" :class="{ on: lockAfter === seconds }" :aria-pressed="lockAfter === seconds" @click="pickLockAfter(seconds)">{{ seconds ? t("settings.minutes", { n: seconds / 60 }) : t("settings.lockNow") }}</button></span></div>
      </div>
      <p class="hint" style="padding:6px 10px 8px">{{ t("settings.lockHint") }}</p>
    </section>
    <div class="lbl"><span>{{ t("settings.terminal") }}</span></div>
    <section data-h="card" data-cut="6" style="padding:2px 6px">
      <div data-h="list">
        <div class="r" data-h="row" style="min-height:46px"><span class="tx"><span class="nm" style="font-size:calc(var(--fs)*13.5px)">{{ t("settings.idle") }}</span></span><span class="mt">{{ minutes(hello?.grant.idle) }}</span></div>
        <div class="r" data-h="row" style="min-height:46px"><span class="tx"><span class="nm" style="font-size:calc(var(--fs)*13.5px)">{{ t("settings.max") }}</span></span><span class="mt">{{ minutes(hello?.grant.max) }}</span></div>
      </div>
      <p class="hint" style="padding:6px 10px 8px">{{ t("settings.rightsHint") }}</p>
    </section>
    <Notices />
    <div class="lbl"><span>{{ t("settings.language") }}</span></div>
    <section data-h="card" data-cut="6" style="padding:2px 6px">
      <div data-h="list"><button type="button" class="r" data-h="row" style="min-height:46px" @click="picking = true"><span class="tx"><span class="nm" style="font-size:calc(var(--fs)*13.5px)">{{ LANGUAGES.find((each) => each.code === lang)?.name }}</span><span class="ln">{{ userLang ? t("settings.langOwn") : t("settings.langMac") }}</span></span><span class="chev"><Icon name="chevron" :size="15" /></span></button></div>
    </section>
    <div class="lbl"><span>{{ t("update.section") }}</span></div>
    <section data-h="card" data-cut="6" style="padding:2px 6px">
      <div data-h="list">
        <div class="r" data-h="row" style="min-height:58px">
          <span class="mk" :class="app.tone"><Icon :name="app.icon as any" :size="17" /></span>
          <span class="tx"><span class="nm" style="font-size:calc(var(--fs)*13.5px)">{{ app.title }}</span><span class="ln">{{ app.line }}</span></span>
          <button v-if="app.take" type="button" data-h="btn" data-primary data-cut="4" style="height:34px;padding:0 14px" @click="start">{{ t("update.button") }}</button>
          <button v-else type="button" data-h="btn" data-cut="4" style="height:34px;padding:0 12px" :disabled="update.phase === 'checking'" @click="check(true)">{{ t("update.checkNow") }}</button>
        </div>
        <label class="r" data-h="row" style="min-height:58px"><span class="tx"><span class="nm" style="font-size:calc(var(--fs)*13.5px)">{{ t("update.auto") }}</span><span class="ln" style="white-space:normal">{{ t("update.autoHint") }}</span></span><input type="checkbox" role="switch" data-h="switch" :checked="auto" @change="setAuto(($event.target as HTMLInputElement).checked)" /></label>
      </div>
    </section>
    <div class="sp"></div>
    <button type="button" class="big wide" data-h="btn" data-tone="bad" data-cut="6" @click="forgetting = true">{{ t("settings.forget") }}</button>
    <p class="hint" style="text-align:center;margin-bottom:10px">{{ t("settings.version", { version, lang: LANGUAGES.find((each) => each.code === lang)?.name ?? "" }) }}</p>
  </div>

  <Sheet v-if="picking" @close="picking = false">
    <p class="h2">{{ t("settings.language") }}</p>
    <div data-h="list" data-stretch style="margin:0 -4px;max-height:55vh;overflow-y:auto">
      <div class="opt" data-h="row" data-press @click="pick(null); picking = false"><span data-h="check" :aria-checked="!userLang"></span>{{ t("settings.langMac") }}</div>
      <div v-for="each in LANGUAGES" :key="each.code" class="opt" data-h="row" data-press @click="pick(each.code); picking = false"><span data-h="check" :aria-checked="userLang === each.code"></span>{{ each.name }}</div>
    </div>
  </Sheet>
  <Confirm v-if="forgetting" :title="t('settings.forgetAsk', { mac: link.mac ?? '' })" :body="t('settings.forgetBody')" :button="t('settings.forgetButton')" tone="bad" :busy="busy" @ok="unpair" @close="forgetting = false" />
</template>
