<script setup lang="ts">
// The link's states shown over the app: connecting, lost, revoked, version. Nothing old is shown
// meanwhile: the app only shows what it has from a Mac it is connected to.
import Icon from "@pw/components/Icon.vue";
import PitwallGlyph from "@pw/components/PitwallGlyph.vue";
import Spinner from "@pw/components/Spinner.vue";
import { forget } from "../lib/mac";
import { t } from "../lib/i18n";
import { boot, lastErr, link, retry, unlock } from "../lib/store";
import { watch } from "vue";
import { check, megabytes, newer, start, update } from "../lib/update";
const props = defineProps<{ status: string }>();

// A Mac that speaks a newer protocol: the newest release of the app is looked for at once.
watch(
  () => props.status,
  (status) => {
    if (status === "version") void check(true);
  },
  { immediate: true },
);

async function again(): Promise<void> {
  await forget().catch(() => undefined);
  await boot();
}
</script>

<template>
  <!-- The app's lock: the pairing's key is not held, so nothing can be asked of the Mac. The
       system's own sheet opens it (it comes up by itself at a start and on a return). -->
  <template v-if="status === 'locked' || status === 'unlocking'">
    <div class="center">
      <span style="color:var(--strong)"><PitwallGlyph :size="52" /></span>
      <h1 class="ttl" style="font-size:calc(var(--fs)*23px)">{{ t("states.locked") }}</h1>
      <p class="p">{{ t("states.lockedLead") }}</p>
      <button type="button" class="big" data-h="btn" data-primary data-cut="6" style="margin-top:10px;min-width:200px" :disabled="status === 'unlocking'" @click="unlock"><Icon name="lock" :size="17" />{{ t("states.unlock") }}</button>
      <template v-if="lastErr === 'keystore' && status === 'locked'">
        <p class="p s" style="margin-top:14px">{{ t("states.lockedKeyGone") }}</p>
        <button type="button" class="big" data-h="btn" data-cut="6" style="min-width:200px" @click="again">{{ t("states.rePair") }}</button>
      </template>
    </div>
    <p class="hint" style="text-align:center;padding:0 30px 30px">{{ link.mac }}</p>
  </template>

  <template v-else-if="status === 'connecting' || status === 'off'">
    <div class="top"><div class="grow"><h1 class="ttl">{{ t("states.connecting") }}</h1><div class="sub">{{ link.mac }}</div></div></div>
    <div class="center" style="flex:none;padding:40px 28px 26px"><Spinner :size="26" /><p class="p">{{ t("states.connectingLead") }}</p></div>
    <div class="body"><p class="hint" style="padding:0 6px">{{ t("states.connectingHint") }}</p></div>
  </template>

  <template v-else-if="status === 'revoked'">
    <div class="center">
      <span class="faint-t"><Icon name="lock" :size="40" /></span>
      <h1 class="ttl" style="font-size:calc(var(--fs)*22px);white-space:normal">{{ t("states.revoked") }}</h1>
      <p class="p">{{ t("states.revokedLead") }}</p>
      <button type="button" class="big" data-h="btn" data-primary data-cut="6" style="margin-top:12px;min-width:220px" @click="again">{{ t("states.rePair") }}</button>
    </div>
  </template>

  <template v-else-if="status === 'unsure'">
    <div class="top"><div class="grow"><h1 class="ttl">{{ t("states.unsure") }}</h1><div class="sub">{{ link.mac }}</div></div></div>
    <div class="center" style="flex:none;padding:26px 28px 18px"><span class="warn-t"><Icon name="wifi-off" :size="40" /></span><p class="p">{{ t("states.unsureLead") }}</p></div>
    <div class="body scroll">
      <p class="p s" style="padding:0 4px">{{ t("states.unsureHint") }}</p>
      <div class="sp"></div>
      <div class="col" style="margin-bottom:18px">
        <button type="button" class="big wide" data-h="btn" data-primary data-cut="6" @click="retry">{{ t("states.retry") }}</button>
        <button type="button" class="big wide" data-h="btn" data-cut="6" @click="again">{{ t("states.rePair") }}</button>
      </div>
    </div>
  </template>

  <template v-else-if="status === 'version'">
    <div class="top"><div class="grow"><h1 class="ttl">{{ t("states.version") }}</h1><div class="sub">{{ link.mac }}</div></div></div>
    <div class="center" style="flex:none;padding:26px 28px 18px"><span class="warn-t"><Icon name="download" :size="40" /></span><p class="p">{{ t("states.versionLead") }}</p></div>
    <div class="body scroll">
      <section v-if="newer && update.latest" data-h="card" data-cut="6" class="pad">
        <dl class="kv" style="margin:0"><dt>{{ t("update.newVersion") }}</dt><dd class="mono run-t">{{ update.latest.version }} · {{ megabytes(update.latest.size) }}</dd></dl>
      </section>
      <p class="p s" style="padding:0 4px">{{ newer ? t("update.keeps") : update.phase === "checking" ? t("update.checking") : update.unreached ? t("update.unreached") : t("states.versionHint") }}</p>
      <div class="sp"></div>
      <div class="col" style="margin-bottom:18px">
        <button v-if="newer" type="button" class="big wide" data-h="btn" data-primary data-cut="6" @click="start"><Icon name="download" :size="17" />{{ t("update.button") }}</button>
        <button v-if="newer" type="button" class="big wide" data-h="btn" data-cut="6" @click="retry">{{ t("states.retry") }}</button>
        <button v-else type="button" class="big wide" data-h="btn" data-primary data-cut="6" @click="retry">{{ t("states.retry") }}</button>
      </div>
    </div>
  </template>

  <template v-else>
    <div class="top"><div class="grow"><h1 class="ttl">{{ t("states.lost") }}</h1><div class="sub">{{ link.mac }}</div></div></div>
    <div class="center" style="flex:none;padding:26px 28px 18px"><span class="faint-t"><Icon name="wifi-off" :size="40" /></span><p class="p">{{ t("states.lostLead") }}</p></div>
    <div class="body scroll">
      <div class="lbl"><span>{{ t("states.reasons") }}</span></div>
      <section data-h="card" data-cut="6" style="padding:4px 6px">
        <div data-h="list">
          <div class="r" data-h="row"><span class="mk faint-t"><Icon name="moon" :size="16" /></span><span class="tx"><span class="ln" style="white-space:normal;color:var(--ink)">{{ t("states.reasonSleep") }}</span></span></div>
          <div class="r" data-h="row"><span class="mk faint-t"><Icon name="power" :size="16" /></span><span class="tx"><span class="ln" style="white-space:normal;color:var(--ink)">{{ t("states.reasonOff") }}</span></span></div>
          <div class="r" data-h="row"><span class="mk warn-t"><Icon name="shield" :size="16" /></span><span class="tx"><span class="ln" style="white-space:normal;color:var(--ink)">{{ t("states.reasonTailscale") }}</span></span></div>
        </div>
      </section>
      <div class="sp"></div>
      <div class="col" style="margin-bottom:18px"><button type="button" class="big wide" data-h="btn" data-primary data-cut="6" @click="retry">{{ t("states.retry") }}</button></div>
    </div>
  </template>
</template>
