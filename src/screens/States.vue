<script setup lang="ts">
import Icon from "@pw/components/Icon.vue";
import PitwallGlyph from "@pw/components/PitwallGlyph.vue";
import Spinner from "@pw/components/Spinner.vue";
defineProps<{ s: string }>();
</script>
<template>
  <template v-if="s === 'locked' || s === 'locked-bio'">
    <div class="center">
      <span style="color:var(--strong)"><PitwallGlyph :size="52" /></span>
      <div class="ttl" style="font-size:23px">Pitwall kilitli</div>
      <p class="p">Açmak için parmak izini ya da yüzünü kullan. Kilit açılmadan Mac'ten hiçbir içerik istenmez.</p>
      <button type="button" class="big" data-h="btn" data-primary data-cut="6" style="margin-top:10px;min-width:200px"><Icon name="lock" :size="17" />Kilidi aç</button>
    </div>
    <p class="hint" style="text-align:center;padding:0 30px 30px">MacBook Pro · Yönetir</p>
    <template v-if="s === 'locked-bio'">
      <div class="sheet-dim"></div>
      <div style="position:absolute;left:0;right:0;bottom:0;z-index:4;background:#1b1e24;border-radius:26px 26px 0 0;padding:26px 24px 34px;display:flex;flex-direction:column;align-items:center;gap:8px;font-family:Roboto,'Geist Variable',sans-serif">
        <div style="font-size:19px;color:#e8eaed">Pitwall</div>
        <div style="font-size:14px;color:#a8adb5">Kilidi açmak için parmak izini kullan</div>
        <svg width="62" height="62" viewBox="0 0 24 24" fill="none" stroke="#8ab4f8" stroke-width="1.3" stroke-linecap="round" style="margin:18px 0"><path d="M6.5 5.5a8 8 0 0 1 11 0"/><path d="M4.5 9.5a9 9 0 0 1 15 0"/><path d="M8 19c-.8-1.6-1.2-3.4-1.2-5.2a5.2 5.2 0 0 1 10.4 0"/><path d="M12 13.5c0 2.8.8 5.2 2.2 7"/><path d="M9.6 20.6c-.6-1.8-.9-3.6-.9-5.6a3.3 3.3 0 0 1 6.6 0c0 .9.1 1.8.3 2.6"/><path d="M17.4 18.4c-.2-1.2-.3-2.4-.3-3.7"/></svg>
        <div style="font-size:14px;color:#8ab4f8">Vazgeç</div>
        <div style="font-size:11px;color:#7d828a;margin-top:10px">Android sistem penceresi</div>
      </div>
    </template>
  </template>

  <template v-else-if="s === 'connecting'">
    <div class="top"><div class="grow"><div class="ttl">Bağlanıyor</div><div class="sub">MacBook Pro</div></div></div>
    <div class="center" style="flex:none;padding:40px 28px 26px"><Spinner :size="26" /><p class="p">Mac aranıyor. Önce yerel ağ, sonra Tailscale denenir.</p></div>
    <div class="body">
      <section data-h="card" data-cut="6" style="padding:4px 6px">
        <div data-h="list">
          <div class="r" data-h="row"><span class="mk faint-t"><Icon name="close" :size="15" /></span><span class="tx"><span class="nm" style="font-size:14px">Yerel ağ · son adres</span><span class="ln mono">192.168.1.24 · yanıt yok</span></span></div>
          <div class="r" data-h="row"><span class="mk faint-t"><Icon name="close" :size="15" /></span><span class="tx"><span class="nm" style="font-size:14px">Yerel ağ · Bonjour</span><span class="ln">Bu ağda bulunamadı</span></span></div>
          <div class="r" data-h="row"><span class="mk"><Spinner :size="14" /></span><span class="tx"><span class="nm" style="font-size:14px">Tailscale</span><span class="ln mono warn-t">100.101.7.12 · deneniyor</span></span></div>
        </div>
      </section>
      <p class="hint" style="padding:0 6px">Her yolda aynı el sıkışma yapılır. Mac'in anahtarı sabitlenenle aynı değilse bağlantı kurulmaz.</p>
    </div>
  </template>

  <template v-else-if="s === 'unreachable'">
    <div class="top"><div class="grow"><div class="ttl">Mac'e ulaşılamıyor</div><div class="sub">Son deneme 09:41</div></div></div>
    <div class="center" style="flex:none;padding:26px 28px 18px"><span class="faint-t"><Icon name="wifi-off" :size="40" /></span><p class="p">Eski bir durum gösterilmez. Pitwall yalnız Mac'e bağlıyken bilgi gösterir.</p></div>
    <div class="body">
      <div class="lbl"><span>Olası nedenler</span></div>
      <section data-h="card" data-cut="6" style="padding:4px 6px">
        <div data-h="list">
          <div class="r" data-h="row"><span class="mk faint-t"><Icon name="moon" :size="16" /></span><span class="tx"><span class="ln" style="white-space:normal;color:var(--ink)">Mac uyuyor olabilir. Ayarlar › Telefon'daki uyanık tutma seçeneği bunu önler.</span></span></div>
          <div class="r" data-h="row"><span class="mk faint-t"><Icon name="power" :size="16" /></span><span class="tx"><span class="ln" style="white-space:normal;color:var(--ink)">Pitwall kapalı ya da telefon kapısı kapatılmış olabilir.</span></span></div>
          <div class="r" data-h="row"><span class="mk warn-t"><Icon name="shield" :size="16" /></span><span class="tx"><span class="ln" style="white-space:normal;color:var(--ink)">Tailscale bu telefonda kapalıdır. Evden uzaktayken Mac'e yalnız onunla ulaşılır.</span></span></div>
        </div>
      </section>
      <div class="sp"></div>
      <div class="row2" style="margin-bottom:18px"><button type="button" class="big" data-h="btn" data-cut="6">Tailscale'i aç</button><button type="button" class="big" data-h="btn" data-primary data-cut="6">Tekrar dene</button></div>
    </div>
  </template>

  <template v-else-if="s === 'keymismatch'">
    <div class="top"><div class="grow"><div class="ttl bad-t">Bağlantı kurulmadı</div><div class="sub">192.168.1.24 · yerel ağ</div></div></div>
    <div class="body">
      <section data-h="card" data-tone="bad" data-cut="6" class="pad col" style="gap:10px">
        <div style="display:flex;gap:10px;align-items:center" class="bad-t"><Icon name="shield" :size="22" /><span class="h2 bad-t">Bu, eşleştiğin Mac değil</span></div>
        <p class="p" style="color:var(--ink)">Bu adresteki cihaz, eşleştiğin Mac'in anahtarıyla el sıkışamadı. Giden ilk mesajı yalnız o Mac açabilir, bu yüzden hiçbir bilgi açığa çıkmadı.</p>
        <dl class="kv" style="margin:4px 0 0"><dt>Beklenen Mac anahtarı</dt><dd class="mono">7F3A 91C2 0B4E D615</dd><dt>Sonuç</dt><dd class="bad-t">El sıkışma yarıda kaldı</dd></dl>
      </section>
      <p class="p s" style="padding:0 4px">Mac'te telefon anahtarını yenilediysen ya da Pitwall'ı yeniden kurduysan yeniden eşleştir. Böyle bir şey yapmadıysan bu ağa güvenme.</p>
      <div class="sp"></div>
      <div class="col" style="margin-bottom:18px"><button type="button" class="big wide" data-h="btn" data-cut="6">Yeniden eşleştir</button><button type="button" class="big wide" data-h="btn" data-primary data-cut="6">Kapat</button></div>
    </div>
  </template>

  <template v-else-if="s === 'revoked'">
    <div class="center">
      <span class="faint-t"><Icon name="lock" :size="40" /></span>
      <div class="ttl" style="font-size:22px;white-space:normal">Eşleşme kaldırıldı</div>
      <p class="p">Bu telefonun eşleşmesi Mac'ten kaldırıldı. Telefondaki anahtar da silindi.</p>
      <button type="button" class="big" data-h="btn" data-primary data-cut="6" style="margin-top:12px;min-width:220px">Yeniden eşleştir</button>
    </div>
  </template>

  <template v-else-if="s === 'upd-oldver'">
    <div class="top"><div class="grow"><div class="ttl">Sürümler uyuşmuyor</div><div class="sub">MacBook Pro</div></div></div>
    <div class="center" style="flex:none;padding:26px 28px 18px"><span class="warn-t"><Icon name="download" :size="40" /></span><p class="p">Mac'teki Pitwall telefonla daha yeni bir protokol konuşuyor. Bağlantı kurulmadı, hiçbir şey gönderilmedi.</p></div>
    <div class="body">
      <section data-h="card" data-cut="6" class="pad">
        <dl class="kv" style="margin:0"><dt>Mac</dt><dd class="mono">Pitwall 1.50.0 · protokol 2</dd><dt>Telefon</dt><dd class="mono warn-t">1.0.0 · protokol 1</dd><dt>Yeni sürüm</dt><dd class="mono run-t">1.1.0 · 16 MB</dd></dl>
      </section>
      <p class="p s" style="padding:0 4px">Güncelleme eşleşmeyi bozmaz, anahtar telefonda kalır.</p>
      <div class="sp"></div>
      <div class="col" style="margin-bottom:18px"><button type="button" class="big wide" data-h="btn" data-primary data-cut="6"><Icon name="download" :size="17" />1.1.0'a güncelle</button></div>
    </div>
  </template>
  <template v-else-if="s === 'oldver'">
    <div class="top"><div class="grow"><div class="ttl">Sürümler uyuşmuyor</div><div class="sub">MacBook Pro</div></div></div>
    <div class="center" style="flex:none;padding:26px 28px 18px"><span class="warn-t"><Icon name="download" :size="40" /></span><p class="p">Mac'teki Pitwall telefonla daha yeni bir protokol konuşuyor. Bağlantı kurulmadı, hiçbir şey gönderilmedi.</p></div>
    <div class="body">
      <section data-h="card" data-cut="6" class="pad">
        <dl class="kv" style="margin:0"><dt>Mac</dt><dd class="mono">Pitwall 1.50.0 · protokol 2</dd><dt>Telefon</dt><dd class="mono warn-t">1.0.0 · protokol 1</dd></dl>
      </section>
      <p class="p s" style="padding:0 4px">Uygulamanın yeni sürümü Pitwall'ın GitHub sayfasındadır. Güncelleme eşleşmeyi bozmaz, anahtar telefonda kalır.</p>
      <div class="sp"></div>
      <div class="col" style="margin-bottom:18px"><button type="button" class="big wide" data-h="btn" data-primary data-cut="6"><Icon name="download" :size="17" />Güncellemeye bak</button></div>
    </div>
  </template>
</template>
