<script setup lang="ts">
// Design boards for the app's own updates (the canvas of 20 Dec 2026): three ways to tell of a
// new version (Y1 a dot and a row in Settings, Y2 a strip on Home, Y3 a sheet once per version)
// and the states every one of them shares. Made-up data, never the app's.
import Icon from "@pw/components/Icon.vue";
import Back from "../parts/Back.vue";
import Home from "./Home.vue";
defineProps<{ s: string }>();
</script>

<template>
  <!-- Y1 · Settings: the version row and the switch; Home's gear carries a dot (upd-y1-home). -->
  <template v-if="s === 'upd-y1' || s === 'upd-cur' || s === 'upd-checking'">
    <Back title="Ayarlar" />
    <div class="body" style="gap:8px">
      <div class="lbl"><span>Dil</span></div>
      <section data-h="card" data-cut="6" style="padding:2px 6px">
        <div data-h="list"><div class="r" data-h="row" style="min-height:46px"><span class="tx"><span class="nm" style="font-size:13.5px">Türkçe</span><span class="ln">Mac'in dili</span></span><span class="chev"><Icon name="chevron" :size="15" /></span></div></div>
      </section>
      <div class="lbl"><span>Uygulama</span></div>
      <section data-h="card" data-cut="6" style="padding:2px 6px">
        <div data-h="list">
          <div v-if="s === 'upd-y1'" class="r" data-h="row" style="min-height:58px"><span class="mk run-t"><Icon name="download" :size="17" /></span><span class="tx"><span class="nm" style="font-size:13.5px">Pitwall 1.1.0 hazır</span><span class="ln">Telefondaki 1.0.0 · 16 MB</span></span><button type="button" data-h="btn" data-primary data-cut="4" style="height:34px;padding:0 14px">Güncelle</button></div>
          <div v-else-if="s === 'upd-cur'" class="r" data-h="row" style="min-height:58px"><span class="mk run-t"><Icon name="check" :size="17" /></span><span class="tx"><span class="nm" style="font-size:13.5px">Pitwall 1.1.0 güncel</span><span class="ln">Son denetim bugün 10:42</span></span><button type="button" data-h="btn" data-cut="4" style="height:34px;padding:0 12px">Şimdi denetle</button></div>
          <div v-else class="r" data-h="row" style="min-height:58px"><span class="mk faint-t"><Icon name="restart" :size="17" /></span><span class="tx"><span class="nm" style="font-size:13.5px">Yeni sürüme bakılıyor…</span><span class="ln">Telefondaki 1.0.0</span></span><button type="button" data-h="btn" data-cut="4" disabled style="height:34px;padding:0 12px">Şimdi denetle</button></div>
          <label class="r" data-h="row" style="min-height:58px"><span class="tx"><span class="nm" style="font-size:13.5px">Güncellemeleri kendiliğinden denetle</span><span class="ln" style="white-space:normal">Uygulama açılınca GitHub'a yeni sürüm var mı diye sorar. Senden hiçbir şey gönderilmez.</span></span><input type="checkbox" role="switch" data-h="switch" checked /></label>
        </div>
      </section>
      <div class="sp"></div>
      <button type="button" class="big wide" data-h="btn" data-tone="bad" data-cut="6">Eşleşmeyi kaldır</button>
      <p class="hint" style="text-align:center;margin-bottom:10px">Pitwall telefon {{ s === "upd-cur" ? "1.1.0" : "1.0.0" }} · Türkçe</p>
    </div>
  </template>

  <!-- Y2 · a strip on Home, above what waits, until updated or closed for that version. -->
  <template v-else-if="s === 'upd-y2'">
    <Home s="upd-y2" />
  </template>

  <!-- Y1's Home and Y3's sheet ride on Home. -->
  <template v-else-if="s === 'upd-y1-home'">
    <Home s="upd-y1-home" />
  </template>
  <template v-else-if="s === 'upd-y3'">
    <Home s="home-calm" />
    <Teleport to="#ov">
      <div class="sheet-dim"></div>
      <div class="bsheet" data-hroot="dialog" data-modal data-h="pane" data-cut="10">
        <div class="grab"></div>
        <div style="display:flex;gap:12px;align-items:center"><span class="run-t"><Icon name="download" :size="26" /></span><div><p class="h2">Pitwall'ın yeni sürümü hazır</p><p class="hint mono" style="margin-top:3px">1.0.0 → 1.1.0 · 16 MB</p></div></div>
        <p class="p s">Güncelleme eşleşmeyi bozmaz, anahtarlar telefonda kalır. Bu sayfa her sürüm için bir kez açılır, sonra Ayarlar'da durur.</p>
        <div class="row2"><button type="button" class="big" data-h="btn" data-cut="6">Sonra</button><button type="button" class="big" data-h="btn" data-primary data-cut="6"><Icon name="download" :size="17" />Güncelle</button></div>
      </div>
    </Teleport>
  </template>

  <!-- Shared · the download, the one-time permission, ready to install, the failures. -->
  <template v-else>
    <Home s="home-calm" />
    <Teleport to="#ov">
      <div class="sheet-dim"></div>
      <div class="bsheet" data-hroot="dialog" data-modal data-h="pane" data-cut="10">
        <div class="grab"></div>
        <template v-if="s === 'upd-get'">
          <p class="h2">1.1.0 indiriliyor</p>
          <div class="fuelrow" style="grid-template-columns:1fr auto"><span data-h="bar" data-max="100" data-v="61" data-tone="run"></span><span class="v mono">9,8 / 16 MB</span></div>
          <p class="p s">İndirilen dosyanın Pitwall'ın kendi anahtarıyla imzalandığı kurmadan önce denetlenir.</p>
          <button type="button" class="big wide" data-h="btn" data-cut="6">İptal</button>
        </template>
        <template v-else-if="s === 'upd-perm'">
          <div style="display:flex;gap:12px;align-items:center"><span class="warn-t"><Icon name="shield" :size="26" /></span><p class="h2">Android bir kez izin ister</p></div>
          <p class="p s">Pitwall'ın kendini güncelleyebilmesi için açılan sayfada <b class="strong-t">Bu kaynaktan izin ver</b> anahtarını aç ve geri dön. Bu izin yalnız bu uygulama içindir, bir daha sorulmaz.</p>
          <div class="row2"><button type="button" class="big" data-h="btn" data-cut="6">Vazgeç</button><button type="button" class="big" data-h="btn" data-primary data-cut="6"><Icon name="settings" :size="17" />Ayarı aç</button></div>
        </template>
        <template v-else-if="s === 'upd-ready'">
          <div style="display:flex;gap:12px;align-items:center"><span class="run-t"><Icon name="check" :size="26" /></span><div><p class="h2">1.1.0 kurulmaya hazır</p><p class="hint" style="margin-top:3px">İmza denetlendi · 16 MB</p></div></div>
          <p class="p s">Kurulurken Pitwall kapanır. Yeni sürüm kurulunca bir bildirim gelir, ona dokununca uygulama açılır ve kilidini açarsın.</p>
          <button type="button" class="big wide" data-h="btn" data-primary data-cut="6">Kur</button>
        </template>
        <template v-else-if="s === 'upd-err-sign'">
          <div style="display:flex;gap:12px;align-items:center"><span class="bad-t"><Icon name="shield" :size="26" /></span><p class="h2">Güncelleme kurulmadı</p></div>
          <p class="p s">İndirilen dosya Pitwall'ın anahtarıyla imzalanmamış. Dosya silindi, telefona hiçbir şey kurulmadı.</p>
          <button type="button" class="big wide" data-h="btn" data-cut="6">Kapat</button>
        </template>
        <template v-else-if="s === 'upd-err-net'">
          <div style="display:flex;gap:12px;align-items:center"><span class="warn-t"><Icon name="wifi-off" :size="26" /></span><p class="h2">İndirme yarıda kaldı</p></div>
          <p class="p s">GitHub'a ulaşılamadı. Bağlantın dönünce yeniden deneyebilirsin.</p>
          <div class="row2"><button type="button" class="big" data-h="btn" data-cut="6">Kapat</button><button type="button" class="big" data-h="btn" data-primary data-cut="6"><Icon name="restart" :size="17" />Yeniden dene</button></div>
        </template>
      </div>
    </Teleport>
  </template>
</template>
