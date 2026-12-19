<script setup lang="ts">
import { ref } from "vue";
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

const forgetting = ref(false);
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
    <div class="lbl"><span>{{ t("settings.connection") }}</span></div>
    <section data-h="card" data-cut="6" style="padding:2px 6px">
      <div data-h="list">
        <div class="r" data-h="row" style="min-height:46px"><span class="mk"><span data-h="dot" :data-tone="link.status === 'up' ? 'run' : 'off'"></span></span><span class="tx"><span class="nm" style="font-size:13.5px">{{ lan(link.via) ? t("conn.lan") : t("conn.tail") }}</span><span class="ln mono">{{ link.via ?? "—" }}</span></span></div>
      </div>
    </section>
    <div class="lbl"><span>{{ t("settings.security") }}</span></div>
    <section data-h="card" data-cut="6" style="padding:2px 6px">
      <div data-h="list">
        <div class="r" data-h="row" style="min-height:46px"><span class="tx"><span class="nm" style="font-size:13.5px">{{ t("settings.lockAfter") }}</span></span><span data-h="seg" data-cut="4"><button v-for="seconds in [0, 60, 300]" :key="seconds" type="button" :class="{ on: lockAfter === seconds }" :aria-pressed="lockAfter === seconds" @click="pickLockAfter(seconds)">{{ seconds ? t("settings.minutes", { n: seconds / 60 }) : t("settings.lockNow") }}</button></span></div>
      </div>
      <p class="hint" style="padding:6px 10px 8px">{{ t("settings.lockHint") }}</p>
    </section>
    <div class="lbl"><span>{{ t("settings.terminal") }}</span></div>
    <section data-h="card" data-cut="6" style="padding:2px 6px">
      <div data-h="list">
        <div class="r" data-h="row" style="min-height:46px"><span class="tx"><span class="nm" style="font-size:13.5px">{{ t("settings.idle") }}</span></span><span class="mt">{{ minutes(hello?.grant.idle) }}</span></div>
        <div class="r" data-h="row" style="min-height:46px"><span class="tx"><span class="nm" style="font-size:13.5px">{{ t("settings.max") }}</span></span><span class="mt">{{ minutes(hello?.grant.max) }}</span></div>
      </div>
      <p class="hint" style="padding:6px 10px 8px">{{ t("settings.rightsHint") }}</p>
    </section>
    <Notices />
    <div class="lbl"><span>{{ t("settings.language") }}</span></div>
    <section data-h="card" data-cut="6" style="padding:2px 6px">
      <div data-h="list"><button type="button" class="r" data-h="row" style="min-height:46px" @click="picking = true"><span class="tx"><span class="nm" style="font-size:13.5px">{{ LANGUAGES.find((each) => each.code === lang)?.name }}</span><span class="ln">{{ userLang ? t("settings.langOwn") : t("settings.langMac") }}</span></span><span class="chev"><Icon name="chevron" :size="15" /></span></button></div>
    </section>
    <div class="sp"></div>
    <button type="button" class="big wide" data-h="btn" data-tone="bad" data-cut="6" @click="forgetting = true">{{ t("settings.forget") }}</button>
    <p class="hint" style="text-align:center;margin-bottom:10px">{{ t("settings.version", { version, lang: LANGUAGES.find((each) => each.code === lang)?.name ?? "" }) }}</p>
  </div>

  <Sheet v-if="picking" @close="picking = false">
    <p class="h2">{{ t("settings.language") }}</p>
    <div data-h="list" style="margin:0 -4px;max-height:55vh;overflow-y:auto">
      <div class="opt" data-h="row" @click="pick(null); picking = false"><span data-h="check" :aria-checked="!userLang"></span>{{ t("settings.langMac") }}</div>
      <div v-for="each in LANGUAGES" :key="each.code" class="opt" data-h="row" @click="pick(each.code); picking = false"><span data-h="check" :aria-checked="userLang === each.code"></span>{{ each.name }}</div>
    </div>
  </Sheet>
  <Confirm v-if="forgetting" :title="t('settings.forgetAsk', { mac: link.mac ?? '' })" :body="t('settings.forgetBody')" :button="t('settings.forgetButton')" tone="bad" :busy="busy" @ok="unpair" @close="forgetting = false" />
</template>
