<script setup lang="ts">
// The first run: what pairing is, the screen-lock check, the QR scan, the six digits to compare with
// the Mac's, the wait for the Mac's yes, and the summary of what this phone may do.
import { onBeforeUnmount, ref, watch } from "vue";
import Icon from "@pw/components/Icon.vue";
import PitwallGlyph from "@pw/components/PitwallGlyph.vue";
import Spinner from "@pw/components/Spinner.vue";
import { cancel, checkPermissions, Format, openAppSettings, requestPermissions, scan } from "@tauri-apps/plugin-barcode-scanner";
import Back from "../parts/Back.vue";
import Lock from "../parts/Lock.vue";
import { deviceSecure, pair, pairCancel } from "../lib/mac";
import { t } from "../lib/i18n";
import { fail, hello, holdBack, link, onboarding, pairResult, retry } from "../lib/store";

type Step = "welcome" | "nolock" | "scan" | "verify" | "paired" | "fail";
const step = ref<Step>("welcome");
const sas = ref("");
const mac = ref("");
const reason = ref("");
const cameraRefused = ref(false);

watch(
  pairResult,
  (result) => {
    if (!result || step.value !== "verify") return;
    if (result.ok) step.value = "paired";
    else {
      reason.value = t(result.reason === "save" ? "onboard.saveFailed" : "onboard.refused");
      step.value = "fail";
    }
  },
  { immediate: false },
);
onBeforeUnmount(() => void cancel().catch(() => undefined));

/** Back to the start, from a step that ended there. */
function toWelcome(): void {
  step.value = "welcome";
  onboarding.value = false;
}
// The system's back does the same on those steps, rather than closing the app.
let release: (() => void) | null = null;
watch(step, async (now) => {
  release?.();
  release = null;
  if (now !== "nolock" && now !== "fail") return;
  const letGo = await holdBack(() => {
    release = null;
    toWelcome();
  });
  if (step.value === now) release = letGo;
  else letGo();
});
onBeforeUnmount(() => release?.());

const leaveCamera = (): void => void cancel().catch(() => undefined);

async function start(): Promise<void> {
  onboarding.value = true;
  pairResult.value = null;
  if (!(await deviceSecure().catch(() => false))) {
    step.value = "nolock";
    return;
  }
  await read();
}

async function read(): Promise<void> {
  // The camera is asked for the first time it is needed; refused, the welcome says where to allow it.
  let camera = await checkPermissions().catch(() => "denied");
  if (camera !== "granted") camera = await requestPermissions().catch(() => "denied");
  cameraRefused.value = camera !== "granted";
  if (cameraRefused.value) {
    step.value = "welcome";
    return;
  }
  step.value = "scan";
  // The system's back leaves the camera, not the app.
  const letGo = await holdBack(leaveCamera);
  let content = "";
  try {
    content = (await scan({ formats: [Format.QRCode] })).content;
  } catch (error) {
    // The user left the camera, or it was refused: back to the start.
    letGo();
    fail(error);
    step.value = "welcome";
    return;
  }
  letGo();
  try {
    const reply = await pair(content, deviceName());
    sas.value = `${reply.sas.slice(0, 3)} ${reply.sas.slice(3)}`;
    mac.value = reply.mac;
    step.value = "verify";
  } catch (error) {
    const code = (error as { err?: string })?.err ?? "";
    // The user's own "cancel" is no failure; the Mac's words (`msg`) are never shown, only ours.
    if (code === "cancelled") {
      step.value = "welcome";
      return;
    }
    if (code === "no-lock") {
      step.value = "nolock";
      return;
    }
    // Only the catalog's words are shown, never the Mac's or the system's own text.
    const key = [`onboard.err.${code}`, `err.${code}`].find((each) => t(each) !== each);
    reason.value = key ? t(key) : t("onboard.pairFailed");
    step.value = "fail";
  }
}

const deviceName = (): string => {
  const model = /Android[^;]*;\s*([^;)]+?)(?:\sBuild|\))/.exec(navigator.userAgent)?.[1]?.trim();
  return model || t("onboard.deviceName");
};

async function stop(): Promise<void> {
  await pairCancel().catch(() => undefined);
  step.value = "welcome";
  onboarding.value = false;
}
function finish(): void {
  onboarding.value = false;
  // The pairing's own connection normally started when it was made: make sure of it.
  if (link.value.status !== "up" && link.value.status !== "connecting") retry();
}
</script>

<template>
  <template v-if="step === 'welcome'">
    <div class="center" style="gap:14px;padding-top:30px">
      <span style="color:var(--strong)"><PitwallGlyph :size="58" /></span>
      <h1 class="ttl" style="font-size:calc(var(--fs)*25px);white-space:normal">{{ t("onboard.title") }}</h1>
      <p class="p">{{ t("onboard.lead") }}</p>
    </div>
    <div class="body" style="flex:none;gap:12px">
      <section data-h="card" data-cut="6" style="padding:4px 6px">
        <div data-h="list">
          <div v-for="n in 3" :key="n" class="r" data-h="row"><span class="mk mono strong-t">{{ n }}</span><span class="tx"><span class="ln" style="white-space:normal;color:var(--ink)">{{ t(`onboard.step${n}`) }}</span></span></div>
        </div>
      </section>
      <section v-if="cameraRefused" data-h="card" data-cut="6" class="pad col" style="gap:10px">
        <p class="p s" style="color:var(--ink)">{{ t("onboard.cameraRefused") }}</p>
        <button type="button" class="big wide" data-h="btn" data-cut="6" @click="openAppSettings().catch(() => undefined)">{{ t("onboard.cameraSettings") }}</button>
      </section>
      <button type="button" class="big wide" data-h="btn" data-primary data-cut="6" @click="start"><Icon name="eye" :size="18" />{{ t("onboard.scan") }}</button>
      <p class="hint" style="text-align:center;padding:0 10px 18px">{{ t("onboard.privacy") }}</p>
    </div>
  </template>

  <template v-else-if="step === 'nolock'">
    <Back :title="t('onboard.nolockTitle')" :to="toWelcome" />
    <div class="center" style="flex:none;padding:30px 28px 18px"><span class="warn-t"><Icon name="lock" :size="40" /></span><p class="p">{{ t("onboard.nolockLead") }}</p></div>
    <div class="body">
      <p class="p s" style="padding:0 4px">{{ t("onboard.nolockHint") }}</p>
      <div class="sp"></div>
      <div class="col" style="margin-bottom:18px"><button type="button" class="big wide" data-h="btn" data-primary data-cut="6" @click="start">{{ t("onboard.again") }}</button></div>
    </div>
  </template>

  <template v-else-if="step === 'scan'">
    <Back :title="t('onboard.scan')" :to="leaveCamera" />
    <div class="body" style="flex:1;justify-content:flex-end">
      <section data-h="card" data-cut="6" class="pad">
        <p class="p" style="color:var(--ink)">{{ t("onboard.scanHint") }}</p>
        <p class="p s" style="margin-top:6px">{{ t("onboard.scanExpiry") }}</p>
        <p class="hint" style="margin-top:6px">{{ t("onboard.cameraLocal") }}</p>
      </section>
    </div>
  </template>

  <template v-else-if="step === 'verify'">
    <div class="top back"><div class="grow"><h1 class="ttl" style="font-size:calc(var(--fs)*19px)">{{ t("onboard.verifyTitle") }}</h1><div class="sub">{{ mac }}</div></div></div>
    <div class="center" style="gap:10px">
      <p class="p">{{ t("onboard.compare") }}</p>
      <div class="mono strong-t" style="font-size:calc(var(--fs)*44px);letter-spacing:.12em;font-weight:600">{{ sas }}</div>
      <p class="p s" style="max-width:300px">{{ t("onboard.compareHint") }}</p>
    </div>
    <div class="body" style="flex:none">
      <section data-h="card" data-cut="6" style="padding:4px 6px">
        <div data-h="list">
          <div class="r" data-h="row"><span class="mk"><Spinner :size="15" /></span><span class="tx"><span class="nm" style="font-size:calc(var(--fs)*14px)">{{ t("onboard.waitMac") }}</span></span></div>
          <div class="r" data-h="row"><span class="mk run-t"><Lock /></span><span class="tx"><span class="nm" style="font-size:calc(var(--fs)*14px)">{{ t("onboard.encrypted") }}</span></span></div>
        </div>
      </section>
      <button type="button" class="big wide" data-h="btn" data-tone="bad" data-cut="6" style="margin-bottom:18px" @click="stop">{{ t("onboard.differ") }}</button>
    </div>
  </template>

  <template v-else-if="step === 'paired'">
    <div class="center" style="flex:none;padding:36px 28px 18px;gap:10px">
      <span data-h="card" data-tone="run" data-cut="8" style="width:58px;height:58px;display:flex;align-items:center;justify-content:center" class="run-t"><Icon name="check" :size="28" /></span>
      <h1 class="ttl" style="font-size:calc(var(--fs)*24px)">{{ t("onboard.pairedTitle") }}</h1>
      <p class="p">{{ t("onboard.pairedLead", { mac: link.mac ?? mac }) }}</p>
    </div>
    <div class="body">
      <section data-h="card" data-cut="6" class="pad">
        <dl class="kv" style="margin:0">
          <dt>{{ t("onboard.kvMac") }}</dt><dd>{{ link.mac ?? mac }}</dd>
          <dt>{{ t("onboard.kvLevel") }}</dt><dd class="strong-t">{{ t(`level.${hello?.level ?? pairResult?.level ?? "watch"}`) }}</dd>
          <dt>{{ t("onboard.kvTerminal") }}</dt><dd>{{ t(`right.${hello?.terminal ?? pairResult?.terminal ?? "off"}`) }}</dd>
        </dl>
      </section>
      <div class="sp"></div>
      <button type="button" class="big wide" data-h="btn" data-primary data-cut="6" style="margin-bottom:18px" @click="finish">{{ t("onboard.begin") }}</button>
    </div>
  </template>

  <template v-else>
    <Back :title="t('onboard.failTitle')" :to="toWelcome" />
    <div class="body">
      <section data-h="card" data-tone="bad" data-cut="6" class="pad col" style="gap:8px">
        <div style="display:flex;gap:10px;align-items:center" class="bad-t"><Icon name="close" :size="20" /><span class="h2 bad-t">{{ reason }}</span></div>
        <p class="p" style="color:var(--ink)">{{ t("onboard.failLead") }}</p>
      </section>
      <section data-h="card" data-cut="6" style="padding:4px 6px">
        <div data-h="list">
          <div class="r" data-h="row"><span class="mk faint-t"><Icon name="clock" :size="16" /></span><span class="tx"><span class="ln" style="white-space:normal;color:var(--ink)">{{ t("onboard.failExpiry") }}</span></span></div>
          <div class="r" data-h="row"><span class="mk faint-t"><Icon name="shield" :size="16" /></span><span class="tx"><span class="ln" style="white-space:normal;color:var(--ink)">{{ t("onboard.failNetwork") }}</span></span></div>
        </div>
      </section>
      <div class="sp"></div>
      <div class="col" style="margin-bottom:18px"><button type="button" class="big wide" data-h="btn" data-primary data-cut="6" @click="start"><Icon name="eye" :size="18" />{{ t("onboard.newCode") }}</button></div>
    </div>
  </template>
</template>
